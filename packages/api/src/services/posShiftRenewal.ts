import { and, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import {
  ownedBusinesses,
  posOperatorSessions,
  posShiftRenewals,
  posTerminals,
  users,
} from "@rabbitty/database-core/schema";
import { branches, restaurants, staff as staffTable } from "@rabbitty/database-restaurant/schema";
import { POS_SHIFT_TERMS_VERSION } from "@rabbitty/legal/posShiftTerms";
import type { getCoreDb, getRestaurantDb } from "../db";

/**
 * ── Renovación de turno POS por el propietario ──────────────────────────────
 *
 * El turno del empleado vence a las 16 h. Cuando el propietario recibe el
 * aviso, puede extenderlo desde el admin o la app con una autorización
 * explícita (términos + casilla). La extensión conserva el mismo token,
 * empleado y terminal; no crea un turno nuevo ni salta el PIN de otro turno.
 *
 * Reglas de autoridad:
 *  · Solo el `ownedBusinesses.ownerId` puede renovar.
 *  · La terminal debe seguir ACTIVE y el turno no debe estar cerrado.
 *  · Un turno vencido hace más de 24 h no se resucita: el empleado debe
 *    iniciar turno con su PIN.
 *  · Cada renovación deja evidencia en `pos_shift_renewals`.
 */

export const POS_SHIFT_EXTENSION_HOURS = 8;
export const POS_SHIFT_MAX_EXPIRED_RENEWAL_HOURS = 24;

export type PosShiftErrorCode = "NOT_FOUND" | "FORBIDDEN" | "PRECONDITION_FAILED";

export class PosShiftError extends Error {
  constructor(
    public readonly code: PosShiftErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PosShiftError";
  }
}

type CoreDb = ReturnType<typeof getCoreDb>;
type RestaurantDb = ReturnType<typeof getRestaurantDb>;

export interface PosShiftRow {
  sessionId: string;
  terminalId: string;
  terminalName: string;
  terminalKind: string | null;
  terminalStatus: string;
  branchId: string;
  businessId: string | null;
  businessName: string | null;
  staffId: string;
  staffName: string;
  staffRole: string | null;
  startedAt: Date | null;
  expiresAt: Date | null;
  remainingMs: number | null;
  expired: boolean;
  canRenew: boolean;
  reason: string | null;
}

interface ShiftContext {
  session: typeof posOperatorSessions.$inferSelect;
  terminal: {
    id: string;
    name: string;
    kind: string | null;
    status: string;
    branchId: string;
    businessId: string | null;
  };
  business: {
    id: string;
    name: string;
    ownerId: string;
    sandbox: boolean;
  } | null;
  staff: { id: string; name: string; role: string | null; isActive: boolean } | null;
  owner: { id: string; email: string | null; firstName: string | null; username: string | null } | null;
}

function asDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function businessForTerminal(
  coreDb: CoreDb,
  restaurantDb: RestaurantDb,
  terminal: { branchId: string; businessId: string | null },
): Promise<{ id: string; name: string; ownerId: string; sandbox: boolean } | null> {
  if (terminal.businessId) {
    const [business] = await coreDb
      .select({
        id: ownedBusinesses.id,
        name: ownedBusinesses.name,
        ownerId: ownedBusinesses.ownerId,
        sandbox: ownedBusinesses.sandbox,
      })
      .from(ownedBusinesses)
      .where(eq(ownedBusinesses.id, terminal.businessId))
      .limit(1);
    if (business) return business;
  }

  // Terminales viejas sin businessId: se resuelve por sucursal → restaurante.
  const [branch] = await restaurantDb
    .select({ restaurantId: branches.restaurantId })
    .from(branches)
    .where(eq(branches.id, terminal.branchId))
    .limit(1);
  if (!branch?.restaurantId) return null;

  const [restaurant] = await restaurantDb
    .select({ businessId: restaurants.businessId })
    .from(restaurants)
    .where(eq(restaurants.id, branch.restaurantId))
    .limit(1);
  if (!restaurant?.businessId) return null;

  const [business] = await coreDb
    .select({
      id: ownedBusinesses.id,
      name: ownedBusinesses.name,
      ownerId: ownedBusinesses.ownerId,
      sandbox: ownedBusinesses.sandbox,
    })
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, restaurant.businessId))
    .limit(1);
  return business ?? null;
}

async function hydrateShift(
  coreDb: CoreDb,
  restaurantDb: RestaurantDb,
  session: typeof posOperatorSessions.$inferSelect,
): Promise<ShiftContext | null> {
  const [terminal] = await coreDb
    .select({
      id: posTerminals.id,
      name: posTerminals.name,
      kind: posTerminals.kind,
      status: posTerminals.status,
      branchId: posTerminals.branchId,
      businessId: posTerminals.businessId,
    })
    .from(posTerminals)
    .where(eq(posTerminals.id, session.terminalId))
    .limit(1);
  if (!terminal || !terminal.branchId) return null;

  const business = await businessForTerminal(coreDb, restaurantDb, {
    branchId: terminal.branchId,
    businessId: terminal.businessId,
  });

  const [staff] = await restaurantDb
    .select({
      id: staffTable.id,
      name: staffTable.name,
      role: staffTable.role,
      isActive: staffTable.isActive,
    })
    .from(staffTable)
    .where(eq(staffTable.id, session.staffId))
    .limit(1);

  let owner: ShiftContext["owner"] = null;
  if (business?.ownerId) {
    const [ownerRow] = await coreDb
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        username: users.username,
      })
      .from(users)
      .where(eq(users.id, business.ownerId))
      .limit(1);
    owner = ownerRow ?? null;
  }

  return {
    session,
    terminal: {
      id: terminal.id,
      name: terminal.name,
      kind: terminal.kind ?? null,
      status: terminal.status,
      branchId: terminal.branchId,
      businessId: business?.id ?? terminal.businessId ?? null,
    },
    business: business ?? null,
    staff: staff
      ? { id: staff.id, name: staff.name, role: staff.role ?? null, isActive: staff.isActive !== false }
      : null,
    owner,
  };
}

function toRow(ctx: ShiftContext, now = Date.now()): PosShiftRow {
  const expiresAt = asDate(ctx.session.expiresAt);
  const remainingMs = expiresAt ? expiresAt.getTime() - now : null;
  const expired = remainingMs != null && remainingMs <= 0;
  const tooOld =
    expiresAt != null &&
    expiresAt.getTime() < now - POS_SHIFT_MAX_EXPIRED_RENEWAL_HOURS * 3_600_000;
  const canRenew =
    !ctx.session.endedAt &&
    ctx.terminal.status === "ACTIVE" &&
    ctx.business != null &&
    !ctx.business.sandbox &&
    !tooOld;

  let reason: string | null = null;
  if (ctx.session.endedAt) reason = "El turno ya fue cerrado.";
  else if (ctx.terminal.status !== "ACTIVE") reason = "La terminal no está activa.";
  else if (!ctx.business) reason = "No se encontró el negocio de la terminal.";
  else if (ctx.business.sandbox) reason = "Los negocios sandbox no usan esta autorización.";
  else if (tooOld) reason = "El turno venció hace más de 24 h; el empleado debe usar su PIN.";

  return {
    sessionId: ctx.session.id,
    terminalId: ctx.terminal.id,
    terminalName: ctx.terminal.name,
    terminalKind: ctx.terminal.kind,
    terminalStatus: ctx.terminal.status,
    branchId: ctx.terminal.branchId,
    businessId: ctx.business?.id ?? null,
    businessName: ctx.business?.name ?? null,
    staffId: ctx.session.staffId,
    staffName: ctx.staff?.name ?? "Empleado",
    staffRole: ctx.staff?.role ?? null,
    startedAt: asDate(ctx.session.startedAt),
    expiresAt,
    remainingMs,
    expired,
    canRenew,
    reason,
  };
}

/** Turnos del propietario (activos o vencidos dentro de la ventana de gracia). */
export async function listOwnerPosShifts(
  coreDb: CoreDb,
  restaurantDb: RestaurantDb,
  ownerId: string,
  options: {
    sessionId?: string;
    expiringWithinHours?: number;
    /** Incluye turnos vencidos dentro de la ventana de gracia (24 h). */
    includeExpired?: boolean;
  } = {},
): Promise<PosShiftRow[]> {
  const businesses = await coreDb
    .select({ id: ownedBusinesses.id })
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.ownerId, ownerId));
  if (businesses.length === 0) return [];

  const businessIds = businesses.map((b) => b.id);

  // Terminales colgadas del negocio y terminales legacy que solo apuntan a una
  // sucursal del restaurante (sin businessId). Sin esto, las terminales viejas
  // no aparecían para el propietario ni en el admin ni en la app.
  const branchRows = await restaurantDb
    .select({ id: branches.id })
    .from(branches)
    .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
    .where(inArray(restaurants.businessId, businessIds));
  const branchIds = branchRows.map((b) => b.id);

  const terminalFilters = [inArray(posTerminals.businessId, businessIds)];
  if (branchIds.length > 0) terminalFilters.push(inArray(posTerminals.branchId, branchIds));

  const terminals = await coreDb
    .select({ id: posTerminals.id })
    .from(posTerminals)
    .where(or(...terminalFilters));
  if (terminals.length === 0) return [];

  const now = new Date();
  const minExpiry = new Date(now.getTime() - POS_SHIFT_MAX_EXPIRED_RENEWAL_HOURS * 3_600_000);
  const maxExpiry = options.expiringWithinHours
    ? new Date(now.getTime() + options.expiringWithinHours * 3_600_000)
    : null;
  const lowerBound = options.includeExpired || !maxExpiry ? minExpiry : now;

  const sessions = await coreDb
    .select()
    .from(posOperatorSessions)
    .where(
      and(
        inArray(posOperatorSessions.terminalId, terminals.map((t) => t.id)),
        isNull(posOperatorSessions.endedAt),
        options.sessionId ? eq(posOperatorSessions.id, options.sessionId) : undefined,
        gt(posOperatorSessions.expiresAt, lowerBound),
        maxExpiry ? lte(posOperatorSessions.expiresAt, maxExpiry) : undefined,
      ),
    )
    .orderBy(posOperatorSessions.expiresAt);

  const rows: PosShiftRow[] = [];
  for (const session of sessions) {
    const ctx = await hydrateShift(coreDb, restaurantDb, session);
    if (ctx) rows.push(toRow(ctx, now.getTime()));
  }
  return rows;
}

/** Candidatos para el aviso proactivo (todos los negocios, ventana de horas). */
export async function listExpiringPosShifts(
  coreDb: CoreDb,
  restaurantDb: RestaurantDb,
  lookaheadHours = 8,
): Promise<Array<PosShiftRow & { ownerId: string; ownerEmail: string | null; ownerName: string | null }>> {
  const now = new Date();
  const until = new Date(now.getTime() + lookaheadHours * 3_600_000);

  const sessions = await coreDb
    .select()
    .from(posOperatorSessions)
    .where(
      and(
        isNull(posOperatorSessions.endedAt),
        gt(posOperatorSessions.expiresAt, now),
        lte(posOperatorSessions.expiresAt, until),
      ),
    )
    .orderBy(posOperatorSessions.expiresAt);

  const rows: Array<PosShiftRow & { ownerId: string; ownerEmail: string | null; ownerName: string | null }> = [];
  for (const session of sessions) {
    const ctx = await hydrateShift(coreDb, restaurantDb, session);
    if (!ctx?.business || !ctx.owner) continue;
    rows.push({
      ...toRow(ctx, now.getTime()),
      ownerId: ctx.owner.id,
      ownerEmail: ctx.owner.email,
      ownerName: ctx.owner.firstName || ctx.owner.username || null,
    });
  }
  return rows;
}

/** Renueva el turno. Lanza `PosShiftError` con un código mapeable a HTTP/tRPC. */
export async function renewPosShift(params: {
  coreDb: CoreDb;
  restaurantDb: RestaurantDb;
  sessionId: string;
  ownerId: string;
  termsVersion: string;
  acceptTerms: boolean;
  source: "admin" | "app";
  ipAddress?: string | null;
  userAgent?: string | null;
  extensionHours?: number;
  /**
   * Concurrencia optimista: la expiración que vio el cliente al abrir el modal.
   * Si el turno cambió (otra renovación, cierre, etc.), se rechaza para no
   * extender dos veces por un doble clic o un reintento de red.
   */
  expectedExpiresAt?: Date | null;
}): Promise<{
  sessionId: string;
  staffId: string;
  terminalId: string;
  previousExpiresAt: Date | null;
  newExpiresAt: Date;
  extensionHours: number;
}> {
  if (params.acceptTerms !== true) {
    throw new PosShiftError("PRECONDITION_FAILED", "Debes aceptar los términos para renovar el turno.");
  }
  if (params.termsVersion !== POS_SHIFT_TERMS_VERSION) {
    throw new PosShiftError(
      "PRECONDITION_FAILED",
      "Los términos cambiaron. Recarga la pantalla y vuelve a aceptarlos.",
    );
  }

  const [session] = await params.coreDb
    .select()
    .from(posOperatorSessions)
    .where(eq(posOperatorSessions.id, params.sessionId))
    .limit(1);
  if (!session) throw new PosShiftError("NOT_FOUND", "No encontramos ese turno.");
  if (session.endedAt) throw new PosShiftError("PRECONDITION_FAILED", "El turno ya fue cerrado.");

  const currentExpiresAt = asDate(session.expiresAt);
  if (
    params.expectedExpiresAt &&
    currentExpiresAt &&
    Math.abs(currentExpiresAt.getTime() - params.expectedExpiresAt.getTime()) > 1_000
  ) {
    throw new PosShiftError(
      "PRECONDITION_FAILED",
      "El turno cambió desde que abriste la pantalla. Recarga y vuelve a intentar.",
    );
  }

  const ctx = await hydrateShift(params.coreDb, params.restaurantDb, session);
  if (!ctx?.business || !ctx.owner) {
    throw new PosShiftError("NOT_FOUND", "No encontramos el negocio de ese turno.");
  }
  if (ctx.business.ownerId !== params.ownerId) {
    throw new PosShiftError("FORBIDDEN", "Solo el propietario del negocio puede renovar el turno.");
  }
  if (ctx.terminal.status !== "ACTIVE") {
    throw new PosShiftError("PRECONDITION_FAILED", "La terminal no está activa.");
  }
  // Captura explícita: el narrowing no cruza el callback de la transacción.
  const business = ctx.business;
  if (business.sandbox) {
    throw new PosShiftError("PRECONDITION_FAILED", "Los negocios sandbox no usan esta autorización.");
  }

  const now = new Date();
  const previous = asDate(session.expiresAt);
  if (
    previous &&
    previous.getTime() < now.getTime() - POS_SHIFT_MAX_EXPIRED_RENEWAL_HOURS * 3_600_000
  ) {
    throw new PosShiftError(
      "PRECONDITION_FAILED",
      "El turno venció hace más de 24 h. El empleado debe iniciar turno con su PIN.",
    );
  }

  const extensionHours = Math.max(
    1,
    Math.min(16, Math.round(params.extensionHours ?? POS_SHIFT_EXTENSION_HOURS)),
  );
  const base = previous && previous.getTime() > now.getTime() ? previous : now;
  const newExpiresAt = new Date(base.getTime() + extensionHours * 3_600_000);

  // La extensión y su evidencia son una sola operación: si falla el registro
  // legal, no debe quedar un turno extendido sin constancia. El SELECT ... FOR
  // UPDATE serializa dos renovaciones simultáneas del mismo turno.
  await params.coreDb.transaction(async (tx) => {
    const [locked] = await tx
      .select({
        id: posOperatorSessions.id,
        expiresAt: posOperatorSessions.expiresAt,
        endedAt: posOperatorSessions.endedAt,
      })
      .from(posOperatorSessions)
      .where(eq(posOperatorSessions.id, session.id))
      .for("update")
      .limit(1);

    if (!locked || locked.endedAt) {
      throw new PosShiftError(
        "PRECONDITION_FAILED",
        "El turno se cerró mientras autorizabas. El empleado debe iniciar turno con su PIN.",
      );
    }

    const lockedExpiry = asDate(locked.expiresAt);
    if (
      currentExpiresAt &&
      lockedExpiry &&
      Math.abs(lockedExpiry.getTime() - currentExpiresAt.getTime()) > 1_000
    ) {
      throw new PosShiftError(
        "PRECONDITION_FAILED",
        "Otra renovación se aplicó primero. Recarga y vuelve a intentar.",
      );
    }

    const updated = await tx
      .update(posOperatorSessions)
      .set({ expiresAt: newExpiresAt, lastSeenAt: now })
      .where(and(eq(posOperatorSessions.id, session.id), isNull(posOperatorSessions.endedAt)))
      .returning({ id: posOperatorSessions.id });

    if (updated.length === 0) {
      throw new PosShiftError(
        "PRECONDITION_FAILED",
        "El turno se cerró mientras autorizabas. El empleado debe iniciar turno con su PIN.",
      );
    }

    await tx.insert(posShiftRenewals).values({
      sessionId: session.id,
      terminalId: session.terminalId,
      businessId: business.id,
      ownerId: params.ownerId,
      staffId: session.staffId,
      termsVersion: params.termsVersion,
      extensionHours,
      previousExpiresAt: previous,
      newExpiresAt,
      source: params.source,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent?.slice(0, 500) ?? null,
    });
  });

  console.info(
    "[POS_SHIFT_RENEW]",
    JSON.stringify({
      sessionId: session.id,
      terminalId: session.terminalId,
      businessId: business.id,
      ownerId: params.ownerId,
      staffId: session.staffId,
      extensionHours,
      previousExpiresAt: previous?.toISOString() ?? null,
      newExpiresAt: newExpiresAt.toISOString(),
      source: params.source,
    }),
  );

  return {
    sessionId: session.id,
    staffId: session.staffId,
    terminalId: session.terminalId,
    previousExpiresAt: previous,
    newExpiresAt,
    extensionHours,
  };
}

/** ¿El turno entra en la ventana de aviso? (prueba pura, sin DB) */
export function isShiftExpiringWithin(
  expiresAt: Date | string | null | undefined,
  now: Date,
  hours: number,
): boolean {
  const expires = asDate(expiresAt);
  if (!expires) return false;
  const diff = expires.getTime() - now.getTime();
  return diff > 0 && diff <= hours * 3_600_000;
}

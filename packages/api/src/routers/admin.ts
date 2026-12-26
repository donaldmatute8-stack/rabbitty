import { z } from "zod";
import { and, asc, eq, inArray, gte, lt, sql, desc } from "drizzle-orm";
import { router, protectedProcedure, adminOnlyProcedure, platformOnlyProcedure, godAdminProcedure, resolveBranchId, resolveRestaurantId, type Context } from "../trpc";
import { TRPCError } from "@trpc/server";
import * as dbSchema from "@rabbitty/database-restaurant";
import { ledgerEntries as ledgerEntries2, branches as dbSchemaBranches, restaurants as dbSchemaRestaurants } from "@rabbitty/database-restaurant/schema";
import { bus, EventTypes } from "@rabbitty/events";
import { restaurants, branches, orders, tables, staff, ledgerEntries, menuCategories, menuItems, bunzEconomicLimits, services } from "@rabbitty/database-restaurant/schema";
import { referrals, users, levels, ownedBusinesses, transactions, treasury, systemSettings, auditEntries, webSessions, niches, nicheRequests, merchantCapacityAccounts } from "@rabbitty/database-core";
import { customers } from "@rabbitty/database-restaurant/schema";
import { miniappClient } from "../services/miniapp-client";
import { getProductStockMap } from "../services/storeStock";
import {
  acceptRecoveryProposal,
  getOrCreateTerms,
  listRecoveryProposals,
  rejectRecoveryProposal,
} from "../services/mcceRecovery";
import { recoveryMode } from "../services/mcce";

/** Resuelve el negocio (afiliado) del contexto actual. */
async function resolveAffiliateId(ctx: Context): Promise<string> {
  const restaurantId = await resolveRestaurantId(ctx);
  if (!restaurantId) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Sucursal no resuelta" });
  }
  const [rest] = await ctx.restaurantDb
    .select({ businessId: restaurants.businessId })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1);
  if (!rest?.businessId) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Negocio no encontrado" });
  }
  return rest.businessId;
}

/** Crea los topes del piloto para un afiliado nuevo (idempotente). */
async function ensureBunzPilotLimits(db: any, affiliateId: string, source: string) {
  await db
    .insert(bunzEconomicLimits)
    .values({
      affiliateId,
      pilotEnabled: true,
      periodDays: 7,
      maxEmissionBunz: 5000,
      maxRedemptionBunz: 5000,
      maxSettlementBunz: 2000,
      notes: source,
    })
    .onConflictDoNothing();
}
/** Push a la app nativa (mismo canal que usa el POS). Devuelve true si entregó. */
async function sendOwnerPush(
  userId: string,
  title: string,
  message: string,
  route: string,
): Promise<boolean> {
  const base = process.env.RABBITTY_MINIAPP_URL;
  const secret = process.env.PUSH_SEND_SECRET;
  if (!base || !secret) return false;
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/api/notifications/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-push-secret": secret },
      body: JSON.stringify({ userId, title, body: message, data: { type: "AFFILIATE", route } }),
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => ({}))) as { sent?: number };
    return Number(data.sent ?? 0) > 0;
  } catch {
    return false;
  }
}

/**
 * Resuelve el negocio del dueño para el re-onboarding: primero por la sucursal
 * en contexto (restaurante → businessId) y, si no, por ownerId. NUNCA usa datos
 * de otro tenant.
 */
async function resolveOwnerBusinessForOnboarding(ctx: Context) {
  let restaurantId: string | null = null;
  let businessId: string | null = null;

  const [branch] = await ctx.restaurantDb
    .select({ restaurantId: branches.restaurantId })
    .from(branches)
    .where(eq(branches.id, ctx.branchId))
    .limit(1);
  restaurantId = branch?.restaurantId ?? null;

  if (restaurantId) {
    const [rest] = await ctx.restaurantDb
      .select({ businessId: restaurants.businessId })
      .from(restaurants)
      .where(eq(restaurants.id, restaurantId))
      .limit(1);
    businessId = rest?.businessId ?? null;
  }

  if (!businessId && ctx.userId) {
    const [own] = await ctx.coreDb
      .select({ id: ownedBusinesses.id })
      .from(ownedBusinesses)
      .where(eq(ownedBusinesses.ownerId, ctx.userId))
      .limit(1);
    businessId = own?.id ?? null;
  }

  if (!businessId) return null;

  const [business] = await ctx.coreDb
    .select()
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, businessId))
    .limit(1);
  if (!business) return null;

  return { business, restaurantId };
}

// Las sucursales de entrenamiento NO deben usarse para operar de verdad: el
// plan de membresía no las incluye y las ventas se registran ahí. Se marcan y
// se ordenan al final para que el conmutador elija siempre una real.
function sortBranchesForSwitcher<
  T extends { id: string; name: string; isActive: boolean | null },
>(list: T[]) {
  const isSandbox = (b: T) => /sandbox|entrenamiento/i.test(b.name);
  return [...list]
    .sort((a, b) => Number(isSandbox(a)) - Number(isSandbox(b)) || a.name.localeCompare(b.name))
    .map((b) => ({ id: b.id, name: b.name, isActive: b.isActive, isSandbox: isSandbox(b) }));
}

export const adminRouter = router({
  getProfile: protectedProcedure.query(async ({ ctx }) => {
    return {
      userId: ctx.userId,
      role: ctx.staffRole ?? "OWNER",
      branchId: ctx.staffBranchId,
    };
  }),

  /**
   * ── Re-onboarding de tenants existentes ──
   * Devuelve si el dueño debe revisar su alta y un resumen de lo que YA tiene
   * inyectado (sucursales, personal, menú). No expone datos de otros negocios.
   */
  onboardingStatus: protectedProcedure.query(async ({ ctx }) => {
    // El staff no re-hace el onboarding del dueño. El God SÍ lo ve cuando
    // abre un tenant (así puede probar el welcome ritual / re-onboarding).
    if (ctx.staffRole) {
      return { pending: false as const, business: null, owner: null, counts: null };
    }

    const found = await resolveOwnerBusinessForOnboarding(ctx);
    if (!found) return { pending: false as const, business: null, owner: null, counts: null };

    const status = String(found.business.status);
    const eligible = status === "APPROVED" || status === "VERIFIED";
    const pending = eligible && !found.business.onboardingCompletedAt;

    let counts: { branches: number; staff: number; menu: number } | null = null;
    if (pending) {
      const [branchRows, staffRows, menuRows] = await Promise.all([
        found.restaurantId
          ? ctx.restaurantDb
              .select({ id: branches.id })
              .from(branches)
              .where(and(eq(branches.restaurantId, found.restaurantId), eq(branches.isActive, true)))
          : Promise.resolve([]),
        ctx.restaurantDb.select({ id: staff.id }).from(staff).where(eq(staff.branchId, ctx.branchId)),
        ctx.restaurantDb.select({ id: menuItems.id }).from(menuItems).where(eq(menuItems.branchId, ctx.branchId)),
      ]);
      counts = { branches: branchRows.length, staff: staffRows.length, menu: menuRows.length };
    }

    const [owner] = await ctx.coreDb
      .select({
        firstName: users.firstName,
        email: users.email,
        phoneNumber: users.phoneNumber,
      })
      .from(users)
      .where(eq(users.id, found.business.ownerId))
      .limit(1);

    return {
      pending,
      business: {
        id: found.business.id,
        name: found.business.name,
        niche: found.business.niche,
        category: found.business.category,
        status,
        address: found.business.address,
        rewardPercentage: found.business.rewardPercentage,
        package: found.business.package,
        creditLimit: found.business.creditLimit,
      },
      owner: owner ?? null,
      counts,
    };
  }),

  /** Catálogo de nichos activos para confirmar el giro en el re-onboarding. */
  /**
   * Admin: cola de solicitudes de nicho (expansión a otros giros).
   * Solo lectura + cambio de estado; no toca negocios ni onboarding.
   */
  listNicheRequests: adminOnlyProcedure
    .input(
      z.object({
        status: z.enum(["PENDING", "CONTACTED", "LAUNCHED", "DISCARDED"]).optional(),
        limit: z.number().int().min(1).max(300).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const rows = await ctx.coreDb
        .select()
        .from(nicheRequests)
        .where(input.status ? eq(nicheRequests.status, input.status) : undefined)
        .orderBy(desc(nicheRequests.createdAt))
        .limit(input.limit ?? 150);
      return rows;
    }),

  /** Admin: resumen por giro y estado (para decidir qué nicho abrir). */
  nicheRequestsSummary: adminOnlyProcedure.query(async ({ ctx }) => {
    const byNiche = await ctx.coreDb
      .select({
        label: nicheRequests.nicheLabel,
        total: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) FILTER (WHERE ${nicheRequests.status} = 'PENDING')::int`,
      })
      .from(nicheRequests)
      .groupBy(nicheRequests.nicheLabel)
      .orderBy(desc(sql`count(*)`))
      .limit(12);

    const [totals] = await ctx.coreDb
      .select({
        total: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) FILTER (WHERE ${nicheRequests.status} = 'PENDING')::int`,
        contacted: sql<number>`count(*) FILTER (WHERE ${nicheRequests.status} = 'CONTACTED')::int`,
        launched: sql<number>`count(*) FILTER (WHERE ${nicheRequests.status} = 'LAUNCHED')::int`,
      })
      .from(nicheRequests);

    return {
      byNiche: byNiche.map((r) => ({ label: r.label, total: Number(r.total), pending: Number(r.pending) })),
      totals: {
        total: Number(totals?.total ?? 0),
        pending: Number(totals?.pending ?? 0),
        contacted: Number(totals?.contacted ?? 0),
        launched: Number(totals?.launched ?? 0),
      },
    };
  }),

  updateNicheRequestStatus: adminOnlyProcedure
    .input(
      z.object({
        id: z.string(),
        status: z.enum(["PENDING", "CONTACTED", "LAUNCHED", "DISCARDED"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await ctx.coreDb
        .update(nicheRequests)
        .set({ status: input.status })
        .where(eq(nicheRequests.id, input.id));
      return { success: true };
    }),

  onboardingNiches: protectedProcedure.query(async ({ ctx }) =>
    ctx.coreDb
      .select({
        id: niches.id,
        name: niches.name,
        icon: niches.icon,
        description: niches.description,
      })
      .from(niches)
      .where(eq(niches.isActive, true))
      .orderBy(asc(niches.order)),
  ),

  /** Marca el re-onboarding como completado (opcionalmente actualiza el nicho). */
  completeOnboarding: protectedProcedure
    .input(z.object({ niche: z.string().max(40).optional() }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.staffRole) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Solo el propietario puede completar el onboarding" });
      }
      const found = await resolveOwnerBusinessForOnboarding(ctx);
      if (!found) throw new TRPCError({ code: "NOT_FOUND", message: "No encontramos tu negocio" });

      const nextNiche = input.niche?.trim() || null;
      if (nextNiche) {
        const [valid] = await ctx.coreDb
          .select({ id: niches.id })
          .from(niches)
          .where(and(eq(niches.id, nextNiche), eq(niches.isActive, true)))
          .limit(1);
        if (!valid) throw new TRPCError({ code: "BAD_REQUEST", message: "Elige un giro válido" });
      }

      await ctx.coreDb
        .update(ownedBusinesses)
        .set({
          ...(nextNiche ? { niche: nextNiche } : {}),
          onboardingCompletedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(ownedBusinesses.id, found.business.id));

      return { success: true, niche: nextNiche ?? found.business.niche };
    }),

  getPendingBusinesses: godAdminProcedure.query(async ({ ctx }) => {
    const list = await ctx.coreDb
      .select({
        id: ownedBusinesses.id,
        ownerId: ownedBusinesses.ownerId,
        name: ownedBusinesses.name,
        category: ownedBusinesses.category,
        niche: ownedBusinesses.niche,
        description: ownedBusinesses.description,
        address: ownedBusinesses.address,
        rewardPercentage: ownedBusinesses.rewardPercentage,
        package: ownedBusinesses.package,
        creditLimit: ownedBusinesses.creditLimit,
        status: ownedBusinesses.status,
        createdAt: ownedBusinesses.createdAt,
        ownerName: users.firstName,
        ownerUsername: users.username,
        ownerPhone: users.phoneNumber,
        ownerEmail: users.email,
        ownerTelegramId: users.telegramId,
      })
      .from(ownedBusinesses)
      .leftJoin(users, eq(ownedBusinesses.ownerId, users.id))
      // Solo lo que realmente requiere acción del God Admin. El filtro vive
      // aquí para no traer toda la base al panel de aprobaciones.
      .where(inArray(ownedBusinesses.status, ["PENDING", "PENDING_VERIFICATION"]))
      .orderBy(desc(ownedBusinesses.createdAt));
    return list;
  }),

  approveOwnedBusiness: godAdminProcedure
    .input(z.object({ id: z.string(), status: z.enum(["APPROVED", "REJECTED"]) }))
    .mutation(async ({ ctx, input }) => {
      const [updated] = await ctx.coreDb
        .update(ownedBusinesses)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(ownedBusinesses.id, input.id))
        .returning();

      if (updated && input.status === "APPROVED") {
        // ── Aprovisionar restaurante + sucursal (idempotente) ──
        // Sin esto, el negocio aprobado no tiene tenancy y no puede entrar al
        // admin ni operar el POS. Los tenants existentes ya lo tienen.
        try {
          const [existingRest] = await ctx.restaurantDb
            .select({ id: restaurants.id })
            .from(restaurants)
            .where(eq(restaurants.businessId, updated.id))
            .limit(1);

          if (!existingRest) {
            const fallbackSlug = `biz-${updated.id.replace(/-/g, "").slice(0, 10)}`;
            const [rest] = await ctx.restaurantDb
              .insert(restaurants)
              .values({
                name: updated.name,
                businessId: updated.id,
                slug: updated.slug || fallbackSlug,
                defaultRewardRate: updated.rewardPercentage ?? 10,
              })
              .returning({ id: restaurants.id });

            if (rest) {
              await ctx.restaurantDb.insert(branches).values({
                name: `Sucursal ${updated.name}`,
                restaurantId: rest.id,
                address: updated.address || updated.name,
                lat: updated.lat ?? 0,
                lng: updated.lng ?? 0,
                isActive: true,
              });
            }
          }
        } catch (provisionError) {
          console.error("[APPROVE] no se pudo aprovisionar restaurante/sucursal:", provisionError);
        }

        // ── Topes del piloto para que el tenant nuevo pueda emitir/redimir ──
        try {
          await ensureBunzPilotLimits(ctx.restaurantDb, updated.id, "Aprobación de negocio");
        } catch (limitsError) {
          console.error("[APPROVE] no se pudieron crear los topes Bunz:", limitsError);
        }

        // ── Aviso al dueño: push nativo primero, Telegram como respaldo ──
        try {
          const [owner] = await ctx.coreDb
            .select({ id: users.id, telegramId: users.telegramId, email: users.email, firstName: users.firstName })
            .from(users)
            .where(eq(users.id, updated.ownerId))
            .limit(1);

          const adminUrl = process.env.NEXT_PUBLIC_APP_URL || "https://admin.rabbitty.me";
          const title = "🎉 Tu negocio está aprobado";
          const body = `${updated.name} ya está activo. Entra a tu panel con tu teléfono o correo.`;

          // Push a la app (si la tiene) y email: el email es el canal real de
          // los negocios que llegan por la web y no tienen Telegram/app.
          let delivered = false;
          if (owner?.id) {
            delivered = await sendOwnerPush(owner.id, title, body, "/business");
          }

          const resendKey =
            process.env.RESEND_API_KEY || process.env.AUTH_RESEND_KEY || process.env.RESEND_KEY;
          if (owner?.email && resendKey) {
            try {
              const html = `
                <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0A0314;padding:24px;color:#fff">
                  <div style="max-width:560px;margin:0 auto;background:linear-gradient(180deg,#130725,#0A0314);border:1px solid rgba(244,63,94,0.35);border-radius:24px;overflow:hidden">
                    <div style="padding:28px 24px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.08)">
                      <p style="margin:0;font-size:11px;font-weight:900;letter-spacing:.25em;color:#F43F5E">RABBITTY</p>
                      <h1 style="margin:8px 0 0;font-size:24px;color:#fff">¡Tu negocio fue aprobado!</h1>
                    </div>
                    <div style="padding:28px 24px">
                      <p style="margin:0 0 12px;font-size:15px;color:#E2E8F0">Hola ${owner.firstName || "equipo"},</p>
                      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#CBD5E1">
                        <strong>${updated.name}</strong> ya está activo en Rabbitty. Ya puedes entrar a tu panel,
                        configurar tu menú y comenzar a operar.
                      </p>
                      <div style="text-align:center;margin:24px 0 8px">
                        <a href="${adminUrl}/login" style="display:inline-block;background:#E91E63;color:#fff;font-weight:900;font-size:14px;padding:14px 30px;border-radius:14px;text-decoration:none">
                          Entrar a mi panel
                        </a>
                      </div>
                      <p style="margin:12px 0 0;font-size:12px;color:#94A3B8;text-align:center">
                        Entra con tu correo o teléfono. Si necesitas ayuda, responde este correo.
                      </p>
                      <div style="margin:20px 0 0;padding:14px 16px;border:1px solid rgba(244,63,94,0.25);border-radius:14px;background:rgba(244,63,94,0.06)">
                        <p style="margin:0 0 6px;font-size:12px;font-weight:800;color:#F9A8D4">
                          Antes de operar: acepta los documentos del servicio
                        </p>
                        <p style="margin:0;font-size:11.5px;line-height:1.6;color:#94A3B8">
                          Al entrar a tu panel te pediremos aceptar los Términos, el Anexo de Pagos,
                          el Aviso de Privacidad y el Reglamento de Bunz. Puedes leerlos antes en
                          <a href="https://app.rabbitty.me/legal" style="color:#F472B6">app.rabbitty.me/legal</a>.
                          Al aceptar registramos la fecha y la versión aceptada.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              `;
              const emailRes = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${resendKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  from: "Rabbitty Team <hola@rabbitty.me>",
                  to: [owner.email],
                  subject: `🎉 Tu negocio ${updated.name} fue aprobado`,
                  html,
                }),
              });
              if (emailRes.ok) delivered = true;
            } catch (emailError) {
              console.error("[APPROVE] no se pudo enviar el correo de aprobación:", emailError);
            }
          }

          const botToken = process.env.TELEGRAM_BOT_TOKEN || process.env.AUTH_TELEGRAM_BOT_TOKEN;
          if (!delivered && owner?.telegramId && botToken) {
            await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: owner.telegramId,
                text:
                  `🎉 Tu negocio ${updated.name} ha sido aprobado.\n\n` +
                  `Entra a tu panel con tu teléfono o correo:\n${adminUrl}/login`,
                disable_web_page_preview: true,
              }),
            }).catch(() => undefined);
          }
        } catch (e) {
          console.error("Error notificando aprobación:", e);
        }
      }

      return { success: true };
    }),

  // Owners ven todos; ADMIN/MANAGER (staff con PIN) solo el restaurante de su sucursal.
  /**
   * ── Tienda: productos con existencias y ventas ──────────────────────────
   *
   * Un producto es un `menu_items` con `kind = 'PRODUCT'`. El stock NO se guarda
   * en la fila: se deriva de la receta (1:1 normalmente) contra `inventory_items`,
   * la misma fuente que descuenta el POS y la app al cobrar. Si la receta tiene
   * sub-recetas, se expande con un CTE recursivo (con tope de profundidad para
   * no colgarse con un ciclo mal cargado).
   *
   * Devuelve también ventas de los últimos 30 días para que el dueño vea qué se
   * mueve, no sólo qué existe.
   */
  /**
   * ── Comisión de plataforma: resumen ──
   * Suma lo congelado en las órdenes (no recalcula con la tarifa de hoy). Es el
   * número que se liquida al comercio y el que ve el hub de Dinero.
   */
  getCommissionSummary: adminOnlyProcedure.query(async ({ ctx }) => {
    const branchId = await resolveBranchId(ctx, undefined);
    const empty = { last30d: 0, last30dBase: 0, last30dOrders: 0, monthToDate: 0, enabled: false, pct: 0 };
    if (!branchId) return empty;

    const [cfg] = await ctx.restaurantDb
      .select({ platformCommission: restaurants.platformCommission })
      .from(branches)
      .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
      .where(eq(branches.id, branchId))
      .limit(1);
    const config = cfg?.platformCommission as { enabled?: boolean; pct?: number } | null;

    type Row = { total: string | number | null; base: string | number | null; orders: string | number | null };
    const read = (res: unknown): Row =>
      ((Array.isArray(res) ? res : (res as { rows?: Row[] })?.rows ?? [])[0] ?? {
        total: 0,
        base: 0,
        orders: 0,
      });

    const last30 = read(
      await ctx.restaurantDb.execute(sql`
        SELECT COALESCE(SUM("commissionCents"), 0) AS total,
               COALESCE(SUM("commissionBaseCents"), 0) AS base,
               COUNT(*) AS orders
        FROM "orders"
        WHERE "branchId" = ${branchId}
          AND "isTest" = false
          AND "commissionCents" > 0
          AND "createdAt" >= now() - interval '30 days'
      `),
    );
    const month = read(
      await ctx.restaurantDb.execute(sql`
        SELECT COALESCE(SUM("commissionCents"), 0) AS total, 0 AS base, 0 AS orders
        FROM "orders"
        WHERE "branchId" = ${branchId}
          AND "isTest" = false
          AND "commissionCents" > 0
          AND "createdAt" >= date_trunc('month', now())
      `),
    );

    return {
      last30d: Number(last30.total ?? 0),
      last30dBase: Number(last30.base ?? 0),
      last30dOrders: Number(last30.orders ?? 0),
      monthToDate: Number(month.total ?? 0),
      enabled: config?.enabled === true,
      pct: typeof config?.pct === "number" ? config.pct : 0,
    };
  }),

  getStoreProducts: adminOnlyProcedure.query(async ({ ctx }) => {
    const branchId = await resolveBranchId(ctx, undefined);
    type StoreProductRow = {
      id: string;
      name: string;
      price: number;
      cost: number;
      kind: string | null;
      imageUrl: string | null;
      requiresShipping: boolean;
      weightGrams: number | null;
      maxPerOrder: number | null;
      isAvailable: boolean;
      sortOrder: number;
      /** null = no controla existencias (producto sin receta) */
      stock: number | null;
      /** Alguno de sus insumos está por debajo del mínimo. */
      lowStock: boolean;
      /**
       * Insumo directo de la receta cuando es 1:1 (un solo insumo, cantidad 1).
       * Permite ajustar existencias desde Tienda sin ir a Inventario. Con recetas
       * compuestas queda null: ahí se administra en Inventario, que es la fuente.
       */
      inventoryItemId: string | null;
      sold30d: number;
      revenue30d: number;
    };
    const empty = {
      products: [] as StoreProductRow[],
      totals: {
        published: 0,
        unpublished: 0,
        outOfStock: 0,
        sold30d: 0,
        revenue30d: 0,
        cost30d: 0,
        margin30d: 0,
      },
    };
    if (!branchId) return empty;

    const rows = await ctx.restaurantDb
      .select()
      .from(dbSchema.menuItems)
      .where(and(eq(dbSchema.menuItems.branchId, branchId), eq(dbSchema.menuItems.kind, "PRODUCT")))
      .orderBy(asc(dbSchema.menuItems.sortOrder), asc(dbSchema.menuItems.name));

    if (rows.length === 0) return empty;

    const ids = rows.map((r) => r.id);
    const idList = sql.join(ids.map((id) => sql`${id}`), sql`, `);

    // Existencias: misma consulta que usa el catálogo del cliente y los
    // invariantes (una sola implementación de la receta contra inventario).
    const stockMap = await getProductStockMap(ctx.restaurantDb, ids);

    const rawSales = (await ctx.restaurantDb.execute(sql`
      SELECT oi."menuItemId" AS id,
             SUM(oi.quantity)::int AS sold,
             SUM(oi."totalPrice")::numeric AS revenue
      FROM "order_items" oi
      JOIN "orders" o ON o.id = oi."orderId"
      WHERE oi."menuItemId" IN (${idList})
        AND o."createdAt" >= now() - interval '30 days'
        AND o."status" NOT IN ('CANCELLED', 'VOIDED')
      GROUP BY oi."menuItemId"
    `)) as unknown;
    const salesRows = (Array.isArray(rawSales)
      ? rawSales
      : (rawSales as { rows?: unknown[] })?.rows ?? []) as Array<{ id: string; sold: number | null; revenue: number | null }>;

    const salesById = new Map(salesRows.map((r) => [r.id, r]));

    const products: StoreProductRow[] = rows.map((row) => {
      const stockInfo = stockMap.get(row.id);
      const stock = stockInfo ? stockInfo.stock : null;
      const sales = salesById.get(row.id);
      return {
        id: row.id,
        name: row.name,
        price: Number(row.price),
        cost: Number(row.cost ?? 0),
        kind: row.kind,
        imageUrl: row.imageUrl,
        requiresShipping: row.requiresShipping,
        weightGrams: row.weightGrams,
        maxPerOrder: row.maxPerOrder,
        isAvailable: row.isAvailable,
        sortOrder: row.sortOrder,
        /** null = el producto no controla existencias (sin receta) */
        stock,
        lowStock: stockInfo?.lowStock ?? false,
        inventoryItemId: stockInfo?.itemId ?? null,
        sold30d: Number(sales?.sold ?? 0),
        revenue30d: Number(sales?.revenue ?? 0),
      };
    });

    const totals = products.reduce(
      (acc, p) => {
        if (p.isAvailable) acc.published += 1;
        else acc.unpublished += 1;
        if (p.stock !== null && p.stock <= 0) acc.outOfStock += 1;
        acc.sold30d += p.sold30d;
        acc.revenue30d += p.revenue30d;
        // Margen con el costo actual del producto (referencia contable).
        acc.cost30d += p.sold30d * p.cost;
        return acc;
      },
      {
        published: 0,
        unpublished: 0,
        outOfStock: 0,
        sold30d: 0,
        revenue30d: 0,
        cost30d: 0,
        margin30d: 0,
      },
    );
    totals.margin30d = totals.revenue30d - totals.cost30d;

    return { products, totals };
  }),

  getRestaurants: adminOnlyProcedure.query(async ({ ctx }) => {
    // ── AISLAMIENTO DE TENANT (fix de fuga) ──
    // Antes, para un dueño esto devolvía TODOS los restaurantes de la plataforma:
    // 626 Café podía leer/editar datos de Ka13. Ahora SIEMPRE se resuelve el
    // restaurante desde la sucursal del contexto (que ya viene validada por
    // tenancy en el route handler, incluida la impersonación de God).
    const branchId = ctx.staffRole && ctx.staffBranchId ? ctx.staffBranchId : ctx.branchId;
    if (!branchId) return [];
    const [branch] = await ctx.restaurantDb
      .select({ restaurantId: branches.restaurantId })
      .from(branches)
      .where(eq(branches.id, branchId))
      .limit(1);
    if (!branch?.restaurantId) return [];
    return ctx.restaurantDb.select().from(restaurants).where(eq(restaurants.id, branch.restaurantId));
  }),

  /**
   * Restaurantes del negocio con sus sucursales — para el conmutador del admin.
   * Aislamiento: el dueño ve los suyos; staff con PIN solo su restaurante.
   */
  getBusinessRestaurants: adminOnlyProcedure.query(async ({ ctx }) => {
    const branchId = ctx.staffRole && ctx.staffBranchId ? ctx.staffBranchId : ctx.branchId;

    // Staff: solo el restaurante de su sucursal (misma regla que getRestaurants).
    if (ctx.staffRole && ctx.staffBranchId) {
      const [branch] = await ctx.restaurantDb
        .select({ restaurantId: branches.restaurantId })
        .from(branches)
        .where(eq(branches.id, branchId))
        .limit(1);
      if (!branch?.restaurantId) return [];
      const rows = await ctx.restaurantDb
        .select({ id: restaurants.id, name: restaurants.name, slug: restaurants.slug })
        .from(restaurants)
        .where(eq(restaurants.id, branch.restaurantId));
      const brs = await ctx.restaurantDb.select().from(branches).where(eq(branches.restaurantId, branch.restaurantId));
      return rows.map((r) => ({
        ...r,
        branches: sortBranchesForSwitcher(brs.filter((b) => b.isActive)),
      }));
    }

    const businessId = await resolveAffiliateId(ctx);
    if (!businessId) return [];

    const rows = await ctx.restaurantDb
      .select({ id: restaurants.id, name: restaurants.name, slug: restaurants.slug })
      .from(restaurants)
      .where(eq(restaurants.businessId, businessId))
      .orderBy(restaurants.name);

    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const brs = await ctx.restaurantDb.select().from(branches).where(inArray(branches.restaurantId, ids));

    return rows.map((r) => ({
      ...r,
      branches: sortBranchesForSwitcher(brs.filter((b) => b.restaurantId === r.id && b.isActive)),
    }));
  }),

  updateRestaurant: adminOnlyProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().optional(),
        // Slug ASCII estricto: a-z0-9 con guiones — evita QRs/startapp rotos
        slug: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])?$/, "Slug inválido (usa minúsculas, números y guiones)").optional(),
        currency: z.string().optional(),
        taxRate: z.number().optional(),
        timezone: z.string().optional(),
        defaultRewardRate: z.number().optional(),
        businessType: z.enum(["restaurant", "cafe", "bar", "dark_kitchen", "food_truck"]).optional(),
        activeModules: z.string().max(5000).optional(),
        acceptsBunz: z.boolean().optional(),
        happyHourStart: z.string().optional().nullable(),
        happyHourEnd: z.string().optional().nullable(),
        happyHourRewardRate: z.number().optional().nullable(),
        printerType: z.string().optional().nullable(),
        printerConfig: z.any().optional().nullable(),
        legalName: z.string().optional().nullable(),
        rfc: z.string().optional().nullable(),
        taxRegime: z.string().optional().nullable(),
        logoUrl: z.string().optional().nullable(),
        email: z.string().optional().nullable(),
        phone: z.string().optional().nullable(),
        address: z.string().optional().nullable(),
        ticketFooter: z.string().optional().nullable(),
        // Tipo de cambio USD/MXN (admin) y expiración de tabs huérfanas
        usdRateMode: z.enum(["AUTO", "MANUAL"]).optional(),
        usdRate: z.number().min(1).max(100).optional().nullable(),
        staleOrderHours: z.number().int().min(1).max(72).optional(),
        showUsdTicket: z.boolean().optional(),
        analyticsProEnabled: z.boolean().optional(),
        // Política de propinas: permite pagar propinas de tarjeta desde caja al cerrar turno
        tipPayoutEnabled: z.boolean().optional(),
        // ── H16: Pagos con Bunz — Nivel B comercial (afiliado) ──
        bunzAvailabilityMode: z.enum(["ALWAYS", "SCHEDULE"]).optional(),
        bunzSchedule: z.string().optional(), // JSON {days:[0..6],start:"HH:MM",end:"HH:MM"}
        bunzMinOrderAmount: z.number().min(0).optional(),
        bunzMaxOrderAmount: z.number().min(0).optional(),
        bunzDailyLimit: z.number().int().min(0).optional(),
        /** % máximo de la factura pagable con Bunz (100 = sin límite) */
        bunzMaxPctOfBill: z.number().int().min(1).max(100).optional(),
        // ── Gratificaciones voluntarias (D-11): catálogo Rabbitty, server guard ──
        gratuityMode: z.enum(["OFF", "POS", "DIGITAL", "BOTH"]).optional(),
        // Solo convierte pcts DENTRO del catálogo [5,10,15] — el afiliado no crea reglas
        gratuityPcts: z.array(z.number().int()).optional(),
        // ── Envío a domicilio (tienda) ──
        // Sin config no se cobra y la app avisa ("por confirmar"). Con tarifa, el
        // checkout la suma a `orders.deliveryFee` y el POS no la vuelve a cobrar.
        deliveryConfig: z
          .object({
            enabled: z.boolean().optional(),
            mode: z.enum(["FLAT", "PROVIDER"]).optional(),
            baseFee: z.number().min(0).max(2000).optional(),
            freeOver: z.number().min(0).max(100000).optional(),
            etaMinutes: z.number().int().min(0).max(240).optional(),
            notes: z.string().max(200).optional(),
            zones: z
              .array(
                z.object({
                  maxKm: z.number().min(0).max(200),
                  fee: z.number().min(0).max(2000),
                }),
              )
              .max(8)
              .optional(),
          })
          .nullable()
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // ── Guard de ownership (IDOR): permitido solo si
      //    (a) tiene staff vinculado a sucursales de este restaurante, o
      //    (b) es dueño del negocio que lo posee, o
      //    (c) es God Admin identificado.
      const staffRows = await ctx.restaurantDb
        .select({ branchId: staff.branchId })
        .from(staff)
        .where(eq(staff.userId, ctx.userId));
      const branchIds = staffRows.map((s) => s.branchId).filter(Boolean);
      let allowed = false;
      if (branchIds.length > 0) {
        const branchRows = await ctx.restaurantDb
          .select({ restaurantId: branches.restaurantId })
          .from(branches)
          .where(inArray(branches.id, branchIds));
        const allowedIds = branchRows.map((b) => b.restaurantId).filter(Boolean);
        allowed = allowedIds.includes(input.id);
      }
      if (!allowed) {
        // ¿Dueño del negocio dueño del restaurante?
        const [restRow] = await ctx.restaurantDb
          .select({ businessId: restaurants.businessId })
          .from(restaurants)
          .where(eq(restaurants.id, input.id))
          .limit(1);
        if (restRow?.businessId) {
          const [owned] = await ctx.coreDb
            .select({ id: ownedBusinesses.id })
            .from(ownedBusinesses)
            .where(eq(ownedBusinesses.ownerId, ctx.userId ?? ""))
            .limit(1);
          allowed = Boolean(owned && owned.id === restRow.businessId);
        }
        if (!allowed && ctx.god2faVerified) {
          const { isGodAdminIdentity } = await import("../services/god2fa");
          allowed = isGodAdminIdentity(ctx.user?.email, ctx.user?.name);
        }
      }
      if (!allowed) {
        throw new TRPCError({ code: "FORBIDDEN", message: "No tienes permisos para modificar este restaurante." });
      }

      const updateData = { ...input } as any;
      delete updateData.address; // Don't save address on restaurants table
      // ── Sanity: gratificaciones solo viven para el catálogo [5,10,15] sorteado pedido en
      //    gratuityRules (el afiliado no puede introducir % custom ni reglas por método) ──
      // H16: sanitiza el schedule JSON (solo días 0-6 + HH:MM) — el afiliado
      // no puede inyectar reglas globales ni campos extra
      if (typeof updateData.bunzSchedule === 'string') {
        try {
          const parsed = JSON.parse(updateData.bunzSchedule);
          const clean = {
            days: Array.isArray(parsed.days) ? parsed.days.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6) : [],
            start: /^\d{2}:\d{2}$/.test(String(parsed.start ?? '')) ? String(parsed.start) : '09:00',
            end: /^\d{2}:\d{2}$/.test(String(parsed.end ?? '')) ? String(parsed.end) : '22:00',
          };
          updateData.bunzSchedule = JSON.stringify(clean);
        } catch {
          delete updateData.bunzSchedule;
        }
      }
      if (updateData.activeModules !== undefined) {
        try {
          const parsed = JSON.parse(updateData.activeModules);
          updateData.activeModules = JSON.stringify(
            Array.from(
              new Set(
                (Array.isArray(parsed) ? parsed : [])
                  .filter((v: unknown) => typeof v === "string")
                  .slice(0, 80)
              )
            )
          );
        } catch {
          delete updateData.activeModules;
        }
      }
      if (updateData.bunzMinOrderAmount !== undefined) updateData.bunzMinOrderAmount = Math.max(0, Number(updateData.bunzMinOrderAmount) || 0);
      if (updateData.bunzMaxOrderAmount !== undefined) updateData.bunzMaxOrderAmount = Math.max(0, Number(updateData.bunzMaxOrderAmount) || 0);
      if (updateData.bunzDailyLimit !== undefined) updateData.bunzDailyLimit = Math.max(0, Math.floor(Number(updateData.bunzDailyLimit) || 0));
      if (updateData.bunzMaxPctOfBill !== undefined) updateData.bunzMaxPctOfBill = Math.min(100, Math.max(1, Math.round(Number(updateData.bunzMaxPctOfBill) || 100)));
      if (Array.isArray(updateData.gratuityPcts)) {
        updateData.gratuityPcts = JSON.stringify(
          updateData.gratuityPcts
            .map((n: number) => Number(n))
            .filter((n: number) => ([5, 10, 15] as number[]).includes(n))
            .sort((a: number, b: number) => a - b)
        );
      }
      await ctx.restaurantDb.update(restaurants).set(updateData).where(eq(restaurants.id, input.id));

      if (input.address !== undefined) {
        if (branchIds.length > 0) {
          // Update the specific branches the user has access to
          await ctx.restaurantDb.update(branches).set({ address: input.address || "" }).where(inArray(branches.id, branchIds));
        } else {
          // Admin mode (no specific branch assigned): update all branches of this restaurant
          await ctx.restaurantDb.update(branches).set({ address: input.address || "" }).where(eq(branches.restaurantId, input.id));
        }
      }

      // Auto-sync directo a la tabla unificada ownedBusinesses (Fuente única de la verdad)
      try {
        const [updated] = await ctx.restaurantDb.select().from(restaurants).where(eq(restaurants.id, input.id));
        if (updated) {
          const rate = typeof updated.defaultRewardRate === "number" && updated.defaultRewardRate > 0 && updated.defaultRewardRate < 1
            ? Math.round(updated.defaultRewardRate * 100)
            : updated.defaultRewardRate;

          if (typeof rate === "number" && rate > 0) {
            // Sincronizar en coreDb: por businessId si existe o por ownerId/nombre del restaurante
            await ctx.coreDb
              .update(ownedBusinesses)
              .set({
                rewardPercentage: rate,
                name: updated.name || undefined,
                updatedAt: new Date(),
              })
              .where(
                updated.businessId && updated.businessId !== "rabbitty-main"
                  ? eq(ownedBusinesses.id, updated.businessId)
                  : eq(ownedBusinesses.ownerId, ctx.userId)
              );
          }
        }
      } catch (syncErr) {
        console.warn("[Admin Sync] Error actualizando ownedBusinesses desde updateRestaurant:", syncErr);
      }

      return { success: true };

    }),

  /**
   * Tipo de cambio USD/MXN del restaurante (o el del staff logueado).
   * AUTO: api gratuita (open.er-api.com) con caché 24h · MANUAL: fija.
   */
  getFxRate: adminOnlyProcedure
    .input(z.object({ restaurantId: z.string().optional() }))
    .query(async ({ ctx, input }) => {
      let restaurantId = input.restaurantId ?? null;
      if (!restaurantId && ctx.staffRole && ctx.staffBranchId) {
        const [branch] = await ctx.restaurantDb
          .select({ restaurantId: branches.restaurantId })
          .from(branches)
          .where(eq(branches.id, ctx.staffBranchId));
        restaurantId = branch?.restaurantId ?? null;
      }
      if (!restaurantId) throw new TRPCError({ code: "BAD_REQUEST", message: "restaurantId requerido" });
      const [row] = await ctx.restaurantDb
        .select({
          id: restaurants.id,
          usdRateMode: restaurants.usdRateMode,
          usdRate: restaurants.usdRate,
          usdRateUpdatedAt: restaurants.usdRateUpdatedAt,
        })
        .from(restaurants)
        .where(eq(restaurants.id, restaurantId))
        .limit(1);
      const { getUsdMxnRate } = await import("../services/fx");
      const info = await getUsdMxnRate(row ?? {});
      return { ...info, restaurantId: row?.id ?? restaurantId };
    }),

  /** Force refresh ahora mismo (persiste en restaurants.usdRate). */
  refreshFxRate: adminOnlyProcedure
    .input(z.object({ restaurantId: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      let restaurantId = input.restaurantId ?? null;
      if (!restaurantId && ctx.staffRole && ctx.staffBranchId) {
        const [branch] = await ctx.restaurantDb
          .select({ restaurantId: branches.restaurantId })
          .from(branches)
          .where(eq(branches.id, ctx.staffBranchId));
        restaurantId = branch?.restaurantId ?? null;
      }
      if (!restaurantId) throw new TRPCError({ code: "BAD_REQUEST", message: "restaurantId requerido" });
      const { resolveUsdRate } = await import("../services/fx");
      const resolved = await resolveUsdRate(ctx.restaurantDb, restaurantId);
      return { success: resolved.info.source === "live-api", ...resolved.info, rate: resolved.rate };
    }),

  verifyBusiness: godAdminProcedure
    .input(z.object({ businessId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [restaurant] = await ctx.restaurantDb.select().from(restaurants).where(eq(restaurants.businessId, input.businessId));
      if (restaurant) {
        await ctx.restaurantDb.update(restaurants).set({ isActive: true }).where(eq(restaurants.id, restaurant.id));
        return { success: true, restaurantId: restaurant.id };
      }
      return { success: false };
    }),

  createCategory: adminOnlyProcedure
    .input(
      z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        sortOrder: z.number().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [category] = await ctx.restaurantDb.insert(dbSchema.menuCategories).values({
        branchId: await resolveBranchId(ctx, undefined),
        name: input.name,
        description: input.description ?? null,
        sortOrder: input.sortOrder ?? 0,
      }).returning();
      return category;
    }),

  updateCategory: adminOnlyProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().optional(),
        description: z.string().optional(),
        sortOrder: z.number().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [existing] = await ctx.restaurantDb
        .select({ id: dbSchema.menuCategories.id })
        .from(dbSchema.menuCategories)
        .where(and(eq(dbSchema.menuCategories.id, input.id), eq(dbSchema.menuCategories.branchId, await resolveBranchId(ctx, undefined))));
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Categoría no encontrada en esta sucursal" });
      }
      await ctx.restaurantDb.update(dbSchema.menuCategories).set(input).where(eq(dbSchema.menuCategories.id, input.id));
      return { success: true };
    }),

  deleteCategory: adminOnlyProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [existing] = await ctx.restaurantDb
        .select({ id: dbSchema.menuCategories.id })
        .from(dbSchema.menuCategories)
        .where(and(eq(dbSchema.menuCategories.id, input.id), eq(dbSchema.menuCategories.branchId, await resolveBranchId(ctx, undefined))));
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Categoría no encontrada en esta sucursal" });
      }
      await ctx.restaurantDb.delete(dbSchema.menuCategories).where(eq(dbSchema.menuCategories.id, input.id));
      return { success: true };
    }),

  createMenuItem: adminOnlyProcedure
    .input(
      z.object({
        categoryId: z.string(),
        name: z.string().min(1),
        description: z.string().optional(),
        price: z.number(),
        cost: z.number().optional(),
        imageUrl: z.string().optional(),
        sku: z.string().optional(),
        isAvailable: z.boolean().optional(),
        sortOrder: z.number().optional(),
        // Tienda: se vende como platillo pero se muestra aparte y puede enviarse.
        kind: z.enum(["DISH", "PRODUCT"]).optional(),
        requiresShipping: z.boolean().optional(),
        weightGrams: z.number().int().nonnegative().optional(),
        maxPerOrder: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [menuItem] = await ctx.restaurantDb.insert(dbSchema.menuItems).values({
        categoryId: input.categoryId,
        branchId: await resolveBranchId(ctx, undefined),
        name: input.name,
        description: input.description ?? null,
        price: input.price,
        cost: input.cost ?? 0,
        imageUrl: input.imageUrl ?? null,
        sku: input.sku ?? null,
        isAvailable: input.isAvailable ?? true,
        sortOrder: input.sortOrder ?? 0,
        kind: input.kind ?? "DISH",
        requiresShipping: input.requiresShipping ?? false,
        weightGrams: input.weightGrams ?? null,
        maxPerOrder: input.maxPerOrder ?? null,
      }).returning();
      return menuItem;
    }),

  updateMenuItem: adminOnlyProcedure
    .input(
      z.object({
        id: z.string(),
        categoryId: z.string().optional(),
        name: z.string().optional(),
        description: z.string().optional(),
        price: z.number().optional(),
        cost: z.number().optional(),
        imageUrl: z.string().optional(),
        sku: z.string().optional(),
        isAvailable: z.boolean().optional(),
        sortOrder: z.number().optional(),
        kind: z.enum(["DISH", "PRODUCT"]).optional(),
        requiresShipping: z.boolean().optional(),
        weightGrams: z.number().int().nonnegative().nullable().optional(),
        maxPerOrder: z.number().int().positive().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [existing] = await ctx.restaurantDb
        .select({ id: dbSchema.menuItems.id })
        .from(dbSchema.menuItems)
        .where(and(eq(dbSchema.menuItems.id, input.id), eq(dbSchema.menuItems.branchId, await resolveBranchId(ctx, undefined))));
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Platillo no encontrado en esta sucursal" });
      }
      // ── Foto anterior ──
      // Si cambia la imagen y la anterior era nuestra (bucket), se borra el objeto
      // para no acumular huérfanos. Si era externa o dataURL, no se toca.
      if (input.imageUrl !== undefined) {
        const [prev] = await ctx.restaurantDb
          .select({ imageUrl: dbSchema.menuItems.imageUrl })
          .from(dbSchema.menuItems)
          .where(eq(dbSchema.menuItems.id, input.id))
          .limit(1);
        const { productImageKeyFromUrl, deleteObject } = await import("../services/mediaStorage");
        const oldKey = productImageKeyFromUrl(prev?.imageUrl ?? null);
        const newKey = productImageKeyFromUrl(input.imageUrl);
        if (oldKey && oldKey !== newKey) {
          await deleteObject(oldKey).catch(() => {
            /* best-effort: un huérfano no rompe nada */
          });
        }
      }

      await ctx.restaurantDb.update(dbSchema.menuItems).set(input).where(eq(dbSchema.menuItems.id, input.id));
      return { success: true };
    }),

  deleteMenuItem: adminOnlyProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [existing] = await ctx.restaurantDb
        .select({ id: dbSchema.menuItems.id })
        .from(dbSchema.menuItems)
        .where(and(eq(dbSchema.menuItems.id, input.id), eq(dbSchema.menuItems.branchId, await resolveBranchId(ctx, undefined))));
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Platillo no encontrado en esta sucursal" });
      }

      // Un platillo con ventas NO se puede borrar: `order_items` lo referencia y
      // Postgres rechaza el DELETE (el POS mostraba "failed query").
      // Si nunca se vendió, se borra de verdad (con sus dependencias); si ya
      // tiene historial, se archiva para no romper tickets ni reportes.
      const [sold] = await ctx.restaurantDb
        .select({ id: dbSchema.orderItems.id })
        .from(dbSchema.orderItems)
        .where(eq(dbSchema.orderItems.menuItemId, input.id))
        .limit(1);

      if (sold) {
        await ctx.restaurantDb
          .update(dbSchema.menuItems)
          .set({ isActive: false, isAvailable: false, updatedAt: new Date() })
          .where(eq(dbSchema.menuItems.id, input.id));
        return { success: true, archived: true };
      }

      try {
        await ctx.restaurantDb.transaction(async (tx: any) => {
          await tx.delete(dbSchema.menuItemModifiers).where(eq(dbSchema.menuItemModifiers.itemId, input.id));
          await tx.delete(dbSchema.menuItemIngredients).where(eq(dbSchema.menuItemIngredients.menuItemId, input.id));
          await tx.delete(dbSchema.dynamicPricingRules).where(eq(dbSchema.dynamicPricingRules.menuItemId, input.id));
          await tx.delete(dbSchema.menuItems).where(eq(dbSchema.menuItems.id, input.id));
        });
        return { success: true, archived: false };
      } catch (err: any) {
        // Red de seguridad: cualquier otra referencia (recetas, promos) → archivar.
        console.error("[deleteMenuItem] hard delete falló, archivando:", err?.message);
        await ctx.restaurantDb
          .update(dbSchema.menuItems)
          .set({ isActive: false, isAvailable: false, updatedAt: new Date() })
          .where(eq(dbSchema.menuItems.id, input.id));
        return { success: true, archived: true };
      }
    }),

  getSalesReport: protectedProcedure
    .input(
      z.object({
        startDate: z.string(),
        endDate: z.string(),
      })
    )
    .query(async ({ ctx, input }) => {
      const start = new Date(input.startDate);
      const end = new Date(input.endDate);
      end.setDate(end.getDate() + 1);

      const result = await ctx.restaurantDb.select().from(orders).where(
        and(
          eq(orders.branchId, ctx.branchId),
          gte(orders.createdAt, start),
          lt(orders.createdAt, end)
        )
      );
      const totalSales = result.reduce((sum, order) => sum + order.total, 0);
      const totalOrders = result.length;
      return { totalSales, totalOrders };
    }),

  importUberEatsMenu: adminOnlyProcedure
    .input(z.object({ branchId: z.string(), url: z.string().url() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const branchId = await resolveBranchId(ctx, input.branchId);
        const response = await fetch(input.url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
            "Accept-Language": "es-MX,es;q=0.8,en-US;q=0.5,en;q=0.3"
          }
        });
        
        if (!response.ok) {
          throw new Error("Failed to fetch UberEats URL");
        }

        const html = await response.text();

        // Extracción sin dependencias: JSON-LD de menú y fallback HTML básico.
        const stripHtml = (input: string) =>
          input
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/gi, " ")
            .replace(/&amp;/gi, "&")
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/g, "'")
            .replace(/\s+/g, " ")
            .trim();

        let menuData: any = null;
        const jsonLdRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
        let ldMatch: RegExpExecArray | null;
        while ((ldMatch = jsonLdRe.exec(html))) {
          try {
            const data = JSON.parse(ldMatch[1] || "{}");
            const candidates = Array.isArray(data) ? data : Array.isArray(data?.["@graph"]) ? data["@graph"] : [data];
            for (const candidate of candidates) {
              if (candidate?.["@type"] === "Restaurant" && candidate.hasMenu) {
                menuData = candidate.hasMenu;
                break;
              }
              if (candidate?.["@type"] === "Menu") {
                menuData = candidate;
                break;
              }
            }
            if (menuData) break;
          } catch {
            continue;
          }
        }

        // Si falló el JSON-LD, extracción básica de encabezados + listas.
        if (!menuData || !menuData.hasMenuSection) {
          const categories: { name: string; items: any[] }[] = [];
          const sectionRe = /<h2[^>]*>([\s\S]*?)<\/h2>\s*<ul[^>]*>([\s\S]*?)<\/ul>/gi;
          let sectionMatch: RegExpExecArray | null;
          while ((sectionMatch = sectionRe.exec(html))) {
            const heading = stripHtml(sectionMatch[1] || "");
            if (!heading || heading.length >= 40 || /Uber/i.test(heading)) continue;
            const items: any[] = [];
            const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
            let liMatch: RegExpExecArray | null;
            while ((liMatch = liRe.exec(sectionMatch[2] || ""))) {
              const textContent = stripHtml(liMatch[1] || "");
              const priceMatch = textContent.match(/\$?\s*(\d+[.,]\d{2})/);
              const price = priceMatch && priceMatch[1] ? parseFloat(priceMatch[1].replace(',', '.')) : 0;
              const name = textContent
                .replace(priceMatch && priceMatch[0] ? priceMatch[0] : '', '')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 80);
              if (name && price > 0) {
                items.push({
                  name,
                  price,
                  description: textContent.substring(0, 255).trim(),
                });
              }
            }
            if (items.length > 0) categories.push({ name: heading, items });
          }

          if (categories.length === 0) {
            throw new Error("No pudimos extraer el menú automáticamente debido a las protecciones de UberEats. Intenta copiar y pegar los platillos.");
          }

          let sortOrder = 0;
          let itemsCount = 0;

          for (const category of categories) {
            const [cat] = await ctx.restaurantDb.insert(dbSchema.menuCategories).values({
              branchId,
              name: category.name,
              sortOrder: sortOrder++,
            }).returning();

            if (!cat) throw new Error("Failed to create category");

            if (category.items.length > 0) {
              const itemsToInsert = category.items.map((item, index) => ({
                categoryId: cat.id,
                branchId,
                name: item.name,
                price: item.price,
                description: item.description || null,
                sortOrder: index,
              }));
              
              await ctx.restaurantDb.insert(dbSchema.menuItems).values(itemsToInsert);
              itemsCount += category.items.length;
            }
          }
          
          return { success: true, message: `Scraping por DOM exitoso: ${categories.length} categorías y ${itemsCount} platillos creados.` };
        }

        // Si tenemos JSON-LD (ideal)
        let sortOrder = 0;
        let itemsCount = 0;
        const sections = Array.isArray(menuData.hasMenuSection) ? menuData.hasMenuSection : [menuData.hasMenuSection];

        for (const section of sections) {
          const [cat] = await ctx.restaurantDb.insert(dbSchema.menuCategories).values({
            branchId,
            name: section.name || "Categoría Importada",
            sortOrder: sortOrder++,
          }).returning();

          if (!cat) {
            throw new Error("Failed to create category");
          }

          if (section.hasMenuItem && Array.isArray(section.hasMenuItem)) {
            for (const item of section.hasMenuItem) {
              const priceMatch = item.offers?.price ? Number(item.offers.price) : 100;
              await ctx.restaurantDb.insert(dbSchema.menuItems).values({
                categoryId: cat.id,
                branchId,
                name: item.name,
                description: item.description?.substring(0, 255) || null,
                price: priceMatch,
                imageUrl: item.image || null,
                sortOrder: itemsCount++,
              });
            }
          }
        }

        return { success: true, message: `¡Menú importado! ${sections.length} categorías y ${itemsCount} platillos extraídos.` };
      } catch (err) {
        throw new Error("No pudimos extraer el menú automáticamente debido a protecciones contra bots.");
      }
    }),

  getBranches: protectedProcedure
    .input(z.object({ includeInactive: z.boolean().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const includeInactive = Boolean(input?.includeInactive);

      const scoped = async (restaurantId: string) => {
        const conditions = [eq(branches.restaurantId, restaurantId)];
        if (!includeInactive) conditions.push(eq(branches.isActive, true));
        return await ctx.restaurantDb.select().from(branches).where(and(...conditions));
      };

      if (ctx.staffRole && ctx.staffBranchId) {
        const conditions = [eq(branches.id, ctx.staffBranchId)];
        if (!includeInactive) conditions.push(eq(branches.isActive, true));
        return await ctx.restaurantDb.select().from(branches).where(and(...conditions));
      }

      // ── Multi-tenant guard: un OWNER (no staff) solo ve las branches de SU negocio ──
      if (ctx.userId) {
        const coreOwned = await import("@rabbitty/database-core/schema").then((m) => m.ownedBusinesses);
        const ownerBiz = await ctx.coreDb
          .select()
          .from(coreOwned)
          .where(eq(coreOwned.ownerId, ctx.userId))
          .limit(1)
          .catch(() => []);
        if (ownerBiz[0]?.id) {
          const ownRest = await ctx.restaurantDb
            .select({ id: restaurants.id })
            .from(restaurants)
            .where(eq(restaurants.businessId, ownerBiz[0].id));
          if (ownRest[0]?.id) return await scoped(ownRest[0].id);
          return [];
        }
      }

      // Sin owner y sin staff: SOLO las sucursales del restaurante en contexto.
      const restaurantId = await resolveRestaurantId(ctx);
      if (!restaurantId) return [];
      return await scoped(restaurantId);
    }),

  createBranch: adminOnlyProcedure
    .input(
      z.object({
        name: z.string().min(2).max(80),
        address: z.string().min(4).max(220),
        phone: z.string().max(30).optional().nullable(),
        cashDropEnabled: z.boolean().optional(),
        cashDropThreshold: z.number().min(0).max(1_000_000).optional(),
        cashDropManagerThreshold: z.number().min(0).max(1_000_000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const restaurantId = await resolveRestaurantId(ctx);
      if (!restaurantId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Restaurante no resuelto" });
      const [branch] = await ctx.restaurantDb
        .insert(branches)
        .values({
          restaurantId,
          name: input.name.trim(),
          address: input.address.trim(),
          phone: input.phone?.trim() || null,
          isActive: true,
          cashDropEnabled: input.cashDropEnabled ?? false,
          cashDropThreshold: input.cashDropThreshold ?? 3000,
          cashDropManagerThreshold: input.cashDropManagerThreshold ?? 1000,
        })
        .returning();
      if (!branch) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudo crear la sucursal" });
      }
      await ctx.coreDb.insert(auditEntries).values({
        userId: ctx.userId ?? null,
        action: "BRANCH_CREATED",
        resource: "branches",
        resourceId: branch.id,
        details: JSON.stringify({ restaurantId, name: branch.name, address: branch.address }),
      });
      return branch;
    }),

  updateBranch: adminOnlyProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(2).max(80).optional(),
        address: z.string().min(4).max(220).optional(),
        phone: z.string().max(30).optional().nullable(),
        isActive: z.boolean().optional(),
        cashDropEnabled: z.boolean().optional(),
        cashDropThreshold: z.number().min(0).max(1_000_000).optional(),
        cashDropManagerThreshold: z.number().min(0).max(1_000_000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const restaurantId = await resolveRestaurantId(ctx);
      if (!restaurantId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Restaurante no resuelto" });
      const [existing] = await ctx.restaurantDb
        .select({ restaurantId: branches.restaurantId })
        .from(branches)
        .where(eq(branches.id, input.id))
        .limit(1);
      if (!existing || existing.restaurantId !== restaurantId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Sucursal no encontrada" });
      }
      const patch: Record<string, unknown> = {};
      if (input.name !== undefined) patch.name = input.name.trim();
      if (input.address !== undefined) patch.address = input.address.trim();
      if (input.phone !== undefined) patch.phone = input.phone?.trim() || null;
      if (input.isActive !== undefined) patch.isActive = input.isActive;
      if (input.cashDropEnabled !== undefined) patch.cashDropEnabled = input.cashDropEnabled;
      if (input.cashDropThreshold !== undefined) patch.cashDropThreshold = input.cashDropThreshold;
      if (input.cashDropManagerThreshold !== undefined) patch.cashDropManagerThreshold = input.cashDropManagerThreshold;
      if (Object.keys(patch).length === 0) return { ok: true };
      const [updated] = await ctx.restaurantDb
        .update(branches)
        .set(patch)
        .where(eq(branches.id, input.id))
        .returning();
      await ctx.coreDb.insert(auditEntries).values({
        userId: ctx.userId ?? null,
        action: "BRANCH_UPDATED",
        resource: "branches",
        resourceId: input.id,
        details: JSON.stringify({ restaurantId, patch }),
      });
      return updated;
    }),

  deactivateBranch: adminOnlyProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const restaurantId = await resolveRestaurantId(ctx);
      if (!restaurantId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Restaurante no resuelto" });
      const active = await ctx.restaurantDb
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.restaurantId, restaurantId), eq(branches.isActive, true)));
      if (active.length <= 1) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "No puedes desactivar la última sucursal activa" });
      }
      const [updated] = await ctx.restaurantDb
        .update(branches)
        .set({ isActive: false })
        .where(and(eq(branches.id, input.id), eq(branches.restaurantId, restaurantId)))
        .returning();
      if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Sucursal no encontrada" });
      await ctx.coreDb.insert(auditEntries).values({
        userId: ctx.userId ?? null,
        action: "BRANCH_DEACTIVATED",
        resource: "branches",
        resourceId: input.id,
        details: JSON.stringify({ restaurantId }),
      });
      return { ok: true };
    }),

  getCrossStoreKpis: protectedProcedure.query(async ({ ctx }) => {
    let allBranches = await ctx.restaurantDb.select().from(branches);
    if (ctx.staffRole && ctx.staffBranchId) {
      allBranches = allBranches.filter(b => b.id === ctx.staffBranchId);
    }
    // Excluir sucursales de entrenamiento (Sandbox) del consolidado financiero Multi-Sucursal de producción
    allBranches = allBranches.filter(
      (b) => !b.name.toLowerCase().includes("sandbox") && !b.name.toLowerCase().includes("entrenamiento")
    );

    const branchKpis = await Promise.all(
      allBranches.map(async (branch) => {
        const [ordersResult, revenueResult] = await Promise.all([
          ctx.restaurantDb.select().from(orders).where(eq(orders.branchId, branch.id)),
          ctx.restaurantDb.select({ sum: orders.total }).from(orders).where(eq(orders.branchId, branch.id)),
        ]);
        return {
          branchId: branch.id,
          branchName: branch.name,
          totalOrders: ordersResult.length,
          totalRevenue: Number(revenueResult[0]?.sum ?? 0),
          totalCustomers: new Set(ordersResult.map((o) => o.customerPhone).filter(Boolean)).size,
          lastOrderAt: ordersResult.length > 0
            ? ordersResult.reduce((latest, o) =>
                o.createdAt && (!latest || o.createdAt > latest) ? o.createdAt : latest,
                null as Date | null
              )
            : null,
        };
      })
    );

    const totals = branchKpis.reduce(
      (acc, b) => ({
        totalOrders: acc.totalOrders + b.totalOrders,
        totalRevenue: acc.totalRevenue + b.totalRevenue,
        totalCustomers: acc.totalCustomers + b.totalCustomers,
      }),
      { totalOrders: 0, totalRevenue: 0, totalCustomers: 0 }
    );

    return {
      totals,
      branches: branchKpis,
      branchCount: allBranches.length,
    };
  }),

  getReferralAnalytics: protectedProcedure.query(async ({ ctx }) => {
    const allReferrals = await ctx.coreDb.select().from(referrals);
    const totalInviters = new Set(allReferrals.map((r) => r.inviterId)).size;
    const totalInvited = new Set(allReferrals.map((r) => r.invitedId)).size;
    return { referrals: allReferrals, totalInviters, totalInvited };
  }),

  getLoyaltyStats: godAdminProcedure.query(async ({ ctx }) => {
    try {
      const allUsers = await ctx.coreDb.select().from(users);
      const allLevels = await ctx.coreDb.select().from(levels);
      const totalBunzEarned = allUsers.reduce((s, u) => s + (u.totalBunzEarned ?? 0), 0);
      const totalSpent = allUsers.reduce((s, u) => s + (u.totalBunzSpent ?? 0), 0);
      const totalHops = allUsers.reduce((s, u) => s + (u.hops ?? 0), 0);
      // Sort on a copy to avoid mutating the original array
      const topUsers = [...allUsers].sort((a, b) => (b.hops ?? 0) - (a.hops ?? 0)).slice(0, 10);
      const levelsWithCount = allLevels.map((l) => ({
        ...l,
        userCount: allUsers.filter((u) => u.levelId === l.id).length,
      }));
      return {
        totalUsers: allUsers.length,
        totalBunzEarned,
        totalSpent,
        totalHops,
        levels: levelsWithCount,
        topUsers,
      };
    } catch (err) {
      // Return safe defaults so the loyalty page renders with mock data instead of crashing
      console.error("[getLoyaltyStats] DB error:", err);
      return {
        totalUsers: 0,
        totalBunzEarned: 0,
        totalSpent: 0,
        totalHops: 0,
        levels: [],
        topUsers: [],
      };
    }
  }),

  getBirthdaySettings: protectedProcedure.query(async ({ ctx }) => {
    const restaurantId = await resolveRestaurantId(ctx);
    if (!restaurantId) throw new TRPCError({ code: "FORBIDDEN", message: "Sin sucursal asignada" });
    const [restaurant] = await ctx.restaurantDb.select().from(restaurants).where(eq(restaurants.id, restaurantId)).limit(1);
    return {
      birthdayBonusBunz: (restaurant as any)?.birthdayBonusBunz ?? 100,
      birthdayMessageTemplate: "¡Feliz cumpleaños {name}! 🎂 Como regalo, te hemos acreditado {bonus} Bunz. ¡Disfruta tu día!",
      isActive: true,
    };
  }),

  updateBirthdaySettings: adminOnlyProcedure
    .input(z.object({
      birthdayBonusBunz: z.number().min(0).default(100),
      birthdayMessageTemplate: z.string().default("¡Feliz cumpleaños {name}! 🎂 Como regalo, te hemos acreditado {bonus} Bunz. ¡Disfruta tu día!"),
      isActive: z.boolean().default(true),
    }))
    .mutation(async ({ ctx, input }) => {
      const restaurantId = await resolveRestaurantId(ctx);
      if (!restaurantId) throw new TRPCError({ code: "FORBIDDEN", message: "Sin sucursal asignada" });
      const [restaurant] = await ctx.restaurantDb.select().from(restaurants).where(eq(restaurants.id, restaurantId)).limit(1);
      if (!restaurant) throw new TRPCError({ code: "NOT_FOUND", message: "No restaurant found" });
      await ctx.restaurantDb.update(restaurants).set(input as any).where(eq(restaurants.id, restaurant.id));
      return { success: true };
    }),

  getUpcomingBirthdays: protectedProcedure.query(async ({ ctx }) => {
    const restaurantId = await resolveRestaurantId(ctx);
    if (!restaurantId) return [];
    const allCustomers = await ctx.restaurantDb
      .select()
      .from(customers)
      .where(and(eq(customers.restaurantId, restaurantId), sql`${customers.birthDate} IS NOT NULL`))
      .orderBy(customers.birthDate)
      .limit(50);
    const today = new Date();
    return allCustomers.map((c) => ({
      ...c,
      daysUntilBirthday: c.birthDate
        ? (new Date(today.getFullYear(), c.birthDate.getMonth(), c.birthDate.getDate()).getTime() - today.getTime()) / 86400000
        : null,
    })).sort((a, b) => (a.daysUntilBirthday ?? 999) - (b.daysUntilBirthday ?? 999));
  }),

  getDashboardStats: protectedProcedure.query(async ({ ctx }) => {
    const [totalOrdersResult, totalRevenueResult, activeTablesResult] = await Promise.all([
      ctx.restaurantDb.select().from(orders).where(eq(orders.branchId, ctx.branchId)),
      ctx.restaurantDb.select({ sum: orders.total }).from(orders).where(eq(orders.branchId, ctx.branchId)),
      ctx.restaurantDb.select().from(tables).where(eq(tables.branchId, ctx.branchId)),
    ]);
    
    const totalOrders = totalOrdersResult.length;
    const totalRevenue = Number(totalRevenueResult[0]?.sum ?? 0);
    const activeTables = activeTablesResult.length;
    
    const totalCustomersResult = await ctx.restaurantDb.select({ count: orders.id }).from(orders).where(eq(orders.branchId, ctx.branchId));
    const totalCustomers = Number(totalCustomersResult[0]?.count ?? 0);
    
    return {
      totalOrders,
      totalRevenue,
      activeTables,
      totalCustomers,
    };
  }),

  sendFeedback: protectedProcedure
    .input(
      z.object({
        type: z.enum(["BUG", "FEEDBACK"]),
        title: z.string().optional(),
        message: z.string().min(1),
        url: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const adminTelegramIds = (process.env.ADMIN_TELEGRAM_IDS || "798431743")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const botToken = process.env.TELEGRAM_BOT_TOKEN || process.env.AUTH_TELEGRAM_BOT_TOKEN;

      const tag = input.type === "BUG" ? "🐞 REPORTE DE ERROR (ADMIN/POS)" : "💡 FEEDBACK DE AFILIADO";
      const userEmail = ctx.user?.email || "Usuario Admin";
      const branchId = ctx.branchId || "N/A";

      const cleanTitle = (input.title || (input.type === "BUG" ? "Error reportado" : "Sugerencia")).trim();
      const cleanMessage = input.message.trim();
      const originUrl = input.url || "Panel Admin";

      // Plain text / safe message to prevent Telegram Markdown parsing rejections
      const safeText =
        `${tag}\n\n` +
        `📌 Título: ${cleanTitle}\n` +
        `📝 Detalle:\n${cleanMessage}\n\n` +
        `👤 Remitente: ${userEmail} (Sucursal: ${branchId})\n` +
        `🌐 Ruta: ${originUrl}`;

      if (botToken) {
        for (const adminId of adminTelegramIds) {
          try {
            const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: adminId,
                text: safeText,
                disable_web_page_preview: true,
              }),
            });
            if (!res.ok) {
              const errBody = await res.text();
              console.error(`[AdminFeedback] Telegram dispatch failed (${res.status}):`, errBody);
            }
          } catch (tErr) {
            console.error("[AdminFeedback] Telegram dispatch error:", tErr);
          }
        }
      } else {
        console.warn("[AdminFeedback] No Telegram Bot Token configured in environment.");
      }

      return { success: true };
    }),

  /**
   * Consulta de inventario y estado de Bunz para el comercio/afiliado autenticado.
   * Usado en apps/admin (Mac, iPad, Web) y POS para mostrar la bóveda de Bunz disponible.
   */
  getAffiliateBunzInventory: protectedProcedure.query(async ({ ctx }) => {
    try {
      // 1. Intentar resolver por ctx.userId (Core user ID)
      let [biz] = ctx.userId
        ? await ctx.coreDb
            .select({
              id: ownedBusinesses.id,
              name: ownedBusinesses.name,
              category: ownedBusinesses.category,
              bunzBalance: ownedBusinesses.bunzBalance,
              package: ownedBusinesses.package,
              rewardPercentage: ownedBusinesses.rewardPercentage,
              status: ownedBusinesses.status,
              creditLimit: ownedBusinesses.creditLimit,
            })
            .from(ownedBusinesses)
            .where(eq(ownedBusinesses.ownerId, ctx.userId))
            .limit(1)
        : [undefined];

      // 2. Si no se encontró por userId directo, buscar por el email del usuario de la sesión
      if (!biz && ctx.user?.email) {
        const [coreUser] = await ctx.coreDb
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, ctx.user.email))
          .limit(1);

        if (coreUser?.id) {
          const [found] = await ctx.coreDb
            .select({
              id: ownedBusinesses.id,
              name: ownedBusinesses.name,
              category: ownedBusinesses.category,
              bunzBalance: ownedBusinesses.bunzBalance,
              package: ownedBusinesses.package,
              rewardPercentage: ownedBusinesses.rewardPercentage,
              status: ownedBusinesses.status,
              creditLimit: ownedBusinesses.creditLimit,
            })
            .from(ownedBusinesses)
            .where(eq(ownedBusinesses.ownerId, coreUser.id))
            .limit(1);
          if (found) biz = found;
        }
      }

      // Si no tiene negocio asociado por userId directo, fallback a primera empresa o defaults seguros
      let firstBiz: typeof biz | undefined = undefined;
      if (!biz) {
        const [foundFirst] = await ctx.coreDb
          .select({
            id: ownedBusinesses.id,
            name: ownedBusinesses.name,
            category: ownedBusinesses.category,
            bunzBalance: ownedBusinesses.bunzBalance,
            package: ownedBusinesses.package,
            rewardPercentage: ownedBusinesses.rewardPercentage,
            status: ownedBusinesses.status,
            creditLimit: ownedBusinesses.creditLimit,
          })
          .from(ownedBusinesses)
          .limit(1);
        firstBiz = foundFirst;
      }

      // ── Resolución por branch (cajeros/pairing con email distinto al owner) —
      // el espejo del negocio que opera la sesión; sin esto cae a firstBiz global. ──
      if (!biz && ctx.branchId) {
        try {
          const [br] = await ctx.restaurantDb
            .select({ restaurantId: dbSchemaBranches.restaurantId })
            .from(dbSchemaBranches)
            .where(eq(dbSchemaBranches.id, ctx.branchId))
            .limit(1);
          if (br?.restaurantId) {
            const [rest] = await ctx.restaurantDb
              .select({ businessId: dbSchemaRestaurants.businessId })
              .from(dbSchemaRestaurants)
              .where(eq(dbSchemaRestaurants.id, br.restaurantId))
              .limit(1);
            if (rest?.businessId) {
              const [foundByBranch] = await ctx.coreDb
                .select({
                  id: ownedBusinesses.id,
                  name: ownedBusinesses.name,
                  category: ownedBusinesses.category,
                  bunzBalance: ownedBusinesses.bunzBalance,
                  package: ownedBusinesses.package,
                  rewardPercentage: ownedBusinesses.rewardPercentage,
                  status: ownedBusinesses.status,
                  creditLimit: ownedBusinesses.creditLimit,
                })
                .from(ownedBusinesses)
                .where(eq(ownedBusinesses.id, rest.businessId))
                .limit(1);
              if (foundByBranch) biz = foundByBranch;
            }
          }
        } catch (brErr) {
          console.warn("[getAffiliateBunzInventory] branch resolution falló:", brErr);
        }
      }

      const targetBiz = biz || firstBiz;

      // ── Métricas desde transactions (fuente semántica del comercio) ──
      // Entregados = recompensas minteadas (+); Redimidos = gastos aceptados (−).
      // Tras un reset de economía, la métrica vigente cuenta solo lo posterior al
      // corte. El histórico se conserva en `transactions` (incluye fiat) y se
      // devuelve aparte para no confundir "entregado histórico" con "vigente".
      let totalBunzMinted = 0;
      let totalBunzRedimido = 0;
      let totalBunzMintedAllTime = 0;
      let totalBunzRedimidoAllTime = 0;
      let resetAt: Date | null = null;
      try {
        const [resetRow] = await ctx.coreDb
          .select({ value: systemSettings.value })
          .from(systemSettings)
          .where(eq(systemSettings.key, "bunz_economy_reset_at"))
          .limit(1);
        if (resetRow?.value) {
          const parsed = new Date(resetRow.value);
          if (!Number.isNaN(parsed.getTime())) resetAt = parsed;
        }
      } catch {
        // Sin marcador de reset: se comporta como antes (todo el historial).
      }

      if (targetBiz?.id) {
        try {
          const [txAgg] = await ctx.coreDb
            .select({
              delivered: sql<number>`COALESCE(SUM(${transactions.bunzMinted}) FILTER (WHERE ${transactions.status} = 'MINTED' OR ${transactions.status} = 'COMPLETED'), 0)::int`,
              redeemed: sql<number>`COALESCE(-SUM(${transactions.bunzMinted}) FILTER (WHERE ${transactions.status} = 'CHARGED'), 0)::int`,
            })
            .from(transactions)
            .where(
              resetAt
                ? and(eq(transactions.businessId, targetBiz.id), gte(transactions.createdAt, resetAt))
                : eq(transactions.businessId, targetBiz.id)
            );
          totalBunzMinted = Number(txAgg?.delivered ?? 0);
          totalBunzRedimido = Number(txAgg?.redeemed ?? 0);

          const [txAllAgg] = await ctx.coreDb
            .select({
              delivered: sql<number>`COALESCE(SUM(${transactions.bunzMinted}) FILTER (WHERE ${transactions.status} = 'MINTED' OR ${transactions.status} = 'COMPLETED'), 0)::int`,
              redeemed: sql<number>`COALESCE(-SUM(${transactions.bunzMinted}) FILTER (WHERE ${transactions.status} = 'CHARGED'), 0)::int`,
            })
            .from(transactions)
            .where(eq(transactions.businessId, targetBiz.id));
          totalBunzMintedAllTime = Number(txAllAgg?.delivered ?? 0);
          totalBunzRedimidoAllTime = Number(txAllAgg?.redeemed ?? 0);
        } catch (aggErr) {
          console.warn("[getAffiliateBunzInventory] Could not aggregate:", aggErr);
        }
      }

      if (biz) {
        return {
          hasBusiness: true,
          businessId: biz.id,
          businessName: biz.name,
          category: biz.category,
          bunzBalance: biz.bunzBalance ?? 0,
          totalBunzMinted,
          totalBunzRedimido,
          totalBunzMintedAllTime,
          totalBunzRedimidoAllTime,
          resetAt: resetAt?.toISOString() ?? null,
          package: biz.package || "Personalizado",
          rewardPercentage: biz.rewardPercentage ?? 10,
          status: biz.status,
          creditLimit: biz.creditLimit ?? 0,
        };
      }

      return {
        hasBusiness: Boolean(firstBiz),
        businessId: firstBiz?.id || null,
        businessName: firstBiz?.name || "Mi Negocio",
        category: firstBiz?.category || "Comercio",
        bunzBalance: firstBiz?.bunzBalance ?? 0,
        totalBunzMinted,
        totalBunzRedimido,
        totalBunzMintedAllTime,
        totalBunzRedimidoAllTime,
        resetAt: resetAt?.toISOString() ?? null,
        package: firstBiz?.package || "Personalizado",
        rewardPercentage: firstBiz?.rewardPercentage ?? 10,
        status: firstBiz?.status || "APPROVED",
        creditLimit: firstBiz?.creditLimit ?? 0,
      };
    } catch (e: any) {
      console.error("[getAffiliateBunzInventory] Error:", e);
      return {
        hasBusiness: false,
        businessId: null,
        businessName: "Mi Negocio",
        category: "Comercio",
        bunzBalance: 0,
        totalBunzMinted: 0,
        totalBunzRedimido: 0,
        totalBunzMintedAllTime: 0,
        totalBunzRedimidoAllTime: 0,
        resetAt: null,
        package: "Sin paquete",
        rewardPercentage: 10,
        status: "APPROVED",
        creditLimit: 0,
      };
    }
  }),

  getTreasuryWelcomeStatus: godAdminProcedure.query(async ({ ctx }) => {
    const allRows = await ctx.coreDb
      .select()
      .from(treasury)
      .orderBy(desc(treasury.createdAt));

    let grossWelcomeDebt = 0;
    let settledWelcomeDebt = 0;
    let grossTreasurySurplus = 0;
    let surplusUsedForSettlements = 0;
    let welcomeBonusesCount = 0;

    for (const row of allRows) {
      const amt = Number(row.amount || 0);
      if (row.type === "welcome_split_debt") {
        grossWelcomeDebt += Math.abs(amt);
        welcomeBonusesCount += 1;
      } else if (row.type === "welcome_debt_settlement") {
        settledWelcomeDebt += Math.max(0, amt);
      } else if (row.type === "fee_used_for_welcome_settlement") {
        surplusUsedForSettlements += Math.abs(amt);
      } else if (amt > 0) {
        grossTreasurySurplus += amt;
      }
    }

    const netOutstandingDebt = Math.max(0, grossWelcomeDebt - settledWelcomeDebt);
    const netNegativeBalance = -netOutstandingDebt;
    const availableSurplusForSettlement = Math.max(0, grossTreasurySurplus - surplusUsedForSettlements);

    // Tope mensual dinámico por afiliado + consumo del mes (tramo afiliado en ledger)
    const [capSetting] = await ctx.coreDb
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, "welcome_bonus_monthly_cap"))
      .limit(1);
    let capConfig: { default: number; overrides: Record<string, number> } = { default: 200, overrides: {} };
    if (capSetting?.value) {
      try {
        const parsed = JSON.parse(capSetting.value);
        capConfig = {
          default: Math.max(0, Number(parsed.default) || 200),
          overrides: parsed.overrides && typeof parsed.overrides === "object" ? parsed.overrides : {},
        };
      } catch {
        // keep defaults
      }
    }

    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const welcomeLedgerRows = await ctx.coreDb
      .select({ payerSubjectId: ledgerEntries.payerSubjectId, amount: ledgerEntries.amountUnits })
      .from(ledgerEntries)
      .where(
        and(
          sql`"idempotencyKey" LIKE 'welcome_aff_%'`,
          sql`"createdAt" >= ${monthStart.toISOString()}`
        )
      );
    const usageByBiz: Record<string, number> = {};
    for (const r of welcomeLedgerRows) {
      usageByBiz[r.payerSubjectId] = (usageByBiz[r.payerSubjectId] || 0) + Math.max(0, Number(r.amount) || 0);
    }
    const businessList = await ctx.coreDb
      .select({ id: ownedBusinesses.id, name: ownedBusinesses.name })
      .from(ownedBusinesses);
    const nameById = new Map(businessList.map((b) => [b.id, b.name]));
    const perBusinessMonthlyUsage = Object.entries(usageByBiz)
      .map(([businessId, used]) => ({
        businessId,
        businessName: nameById.get(businessId) || businessId.slice(0, 8),
        used,
        cap: capConfig.overrides[businessId] ?? capConfig.default,
      }))
      .sort((a, b) => b.used - a.used)
      .slice(0, 15);

    return {
      netNegativeBalance,
      netOutstandingDebt,
      grossWelcomeDebt,
      settledWelcomeDebt,
      welcomeBonusesCount,
      totalFeeIncome: grossTreasurySurplus,
      availableSurplusForSettlement,
      recentEntries: allRows
        .filter((r) => r.type === "welcome_split_debt" || r.type === "welcome_debt_settlement")
        .slice(0, 10),
      capConfig,
      perBusinessMonthlyUsage,
    };
  }),

  settleTreasuryWelcomeDebt: godAdminProcedure
    .input(
      z.object({
        amountToSettle: z.number().min(1).optional(),
        mode: z.enum(["FROM_AVAILABLE_FEES", "FULL_BALANCE_RESET"]).default("FROM_AVAILABLE_FEES"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const allRows = await ctx.coreDb.select().from(treasury);
      let grossWelcomeDebt = 0;
      let settledWelcomeDebt = 0;
      let grossTreasurySurplus = 0;
      let surplusUsedForSettlements = 0;

      for (const row of allRows) {
        const amt = Number(row.amount || 0);
        if (row.type === "welcome_split_debt") grossWelcomeDebt += Math.abs(amt);
        else if (row.type === "welcome_debt_settlement") settledWelcomeDebt += Math.max(0, amt);
        else if (row.type === "fee_used_for_welcome_settlement") surplusUsedForSettlements += Math.abs(amt);
        else if (amt > 0) grossTreasurySurplus += amt;
      }

      const netOutstandingDebt = Math.max(0, grossWelcomeDebt - settledWelcomeDebt);
      const availableSurplusForSettlement = Math.max(0, grossTreasurySurplus - surplusUsedForSettlements);

      if (netOutstandingDebt <= 0) {
        return {
          success: true,
          settledAmount: 0,
          remainingDebt: 0,
          message: "La Tesorería ya está 100% al corriente.",
        };
      }

      let targetSettle = input.amountToSettle
        ? Math.min(input.amountToSettle, netOutstandingDebt)
        : netOutstandingDebt;

      if (input.mode === "FROM_AVAILABLE_FEES") {
        if (availableSurplusForSettlement <= 0) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message:
              "Aún no hay suficientes Bunz acumulados por comisiones en Tesorería. Puedes elegir Respaldo Directo de Reserva Admin.",
          });
        }
        targetSettle = Math.min(targetSettle, availableSurplusForSettlement);
      }

      await ctx.coreDb.insert(treasury).values({
        concept: `Liquidación Manual de Deuda por Bonos de Bienvenida (${
          input.mode === "FROM_AVAILABLE_FEES" ? "Con Comisiones Acumuladas" : "Ajuste de Reserva God Admin"
        })`,
        amount: targetSettle,
        type: "welcome_debt_settlement",
        referenceId: String(ctx.userId || "god_admin"),
        notes: JSON.stringify({
          settledBy: ctx.userId,
          mode: input.mode,
          previousDebt: netOutstandingDebt,
          settledAmount: targetSettle,
          remainingDebt: netOutstandingDebt - targetSettle,
          timestamp: new Date().toISOString(),
        }),
      });

      if (input.mode === "FROM_AVAILABLE_FEES") {
        await ctx.coreDb.insert(treasury).values({
          concept: "Aplicación de Comisiones de Tesorería para Amortizar Bonos de Bienvenida",
          amount: -targetSettle,
          type: "fee_used_for_welcome_settlement",
          referenceId: String(ctx.userId || "god_admin"),
          notes: `Compensación manual autorizada desde Admin Web (${ctx.userId})`,
        });
      }

      await ctx.coreDb.insert(auditEntries).values({
        userId: String(ctx.userId || "god_admin"),
        action: "TREASURY_WELCOME_DEBT_SETTLEMENT",
        resource: "treasury",
        resourceId: "sys_rabbitty_treasury",
        details: JSON.stringify({
          mode: input.mode,
          settledAmount: targetSettle,
          remainingDebt: netOutstandingDebt - targetSettle,
        }),
      });

      return {
        success: true,
        settledAmount: targetSettle,
        remainingDebt: netOutstandingDebt - targetSettle,
      };
    }),

  // ── Readiness del negocio afiliado: checklist REAL con accionables y niveles ──
  getReadiness: protectedProcedure.query(async ({ ctx }) => {
    const branchId = await resolveBranchId(ctx, ctx.branchId);
    const [branchRow] = await ctx.restaurantDb
      .select({
        restaurantId: branches.restaurantId,
        address: branches.address,
        phone: branches.phone,
        name: branches.name,
      })
      .from(branches)
      .where(eq(branches.id, branchId))
      .limit(1);
    const restaurantId = branchRow?.restaurantId ?? "";
    const [rest] = restaurantId
      ? await ctx.restaurantDb
          .select({
            name: restaurants.name,
            phone: restaurants.phone,
            logoUrl: restaurants.logoUrl,
            businessId: restaurants.businessId,
            defaultRewardRate: restaurants.defaultRewardRate,
            printerType: restaurants.printerType,
            activeModules: restaurants.activeModules,
          })
          .from(restaurants)
          .where(eq(restaurants.id, restaurantId))
          .limit(1)
      : [];
    const [biz] = rest?.businessId
      ? await ctx.coreDb
          .select({
            id: ownedBusinesses.id,
            ownerId: ownedBusinesses.ownerId,
            name: ownedBusinesses.name,
            category: ownedBusinesses.category,
            address: ownedBusinesses.address,
            rewardPercentage: ownedBusinesses.rewardPercentage,
            slug: ownedBusinesses.slug,
            logoUrl: ownedBusinesses.logoUrl,
            description: ownedBusinesses.description,
            verificationData: ownedBusinesses.verificationData,
            activeDays: ownedBusinesses.activeDays,
            startTime: ownedBusinesses.startTime,
            endTime: ownedBusinesses.endTime,
            niche: ownedBusinesses.niche,
            capabilities: ownedBusinesses.capabilities,
            participationModel: ownedBusinesses.participationModel,
          })
          .from(ownedBusinesses)
          .where(eq(ownedBusinesses.id, rest.businessId))
          .limit(1)
      : [];

    // ── Nicho / capacidades / módulos activos: readiness adaptado a cada tenant ──
    let nicheRow: { id: string; name: string; capabilities: unknown } | undefined;
    if (biz?.niche) {
      [nicheRow] = await ctx.coreDb
        .select({ id: niches.id, name: niches.name, capabilities: niches.capabilities })
        .from(niches)
        .where(eq(niches.id, biz.niche))
        .limit(1);
    }
    const nicheCaps = (nicheRow?.capabilities ?? {}) as Record<string, unknown>;
    const bizCaps = (biz?.capabilities ?? {}) as Record<string, unknown>;
    const caps: Record<string, unknown> = { ...nicheCaps, ...bizCaps };
    const isLite = biz?.participationModel === "LITE";
    let moduleSet: Set<string> | null = null;
    try {
      const parsedModules = JSON.parse(rest?.activeModules ?? "[]");
      if (Array.isArray(parsedModules) && parsedModules.length > 0) {
        moduleSet = new Set(parsedModules.map(String));
      }
    } catch {
      moduleSet = null;
    }
    const moduleOn = (id: string) => !moduleSet || moduleSet.has(id);
    const features = {
      nicheId: biz?.niche ?? null,
      nicheName: nicheRow?.name ?? biz?.category ?? null,
      isPos: !isLite,
      isLite,
      tables: caps.tables === true,
      tablesEnabled: caps.tables === true && moduleOn("table_layout"),
      kitchen: caps.kitchen === true,
      inventory: caps.inventory === true,
      services: caps.services === true || caps.appointments === true,
      reservations: caps.reservations === true || caps.bookings === true,
      memberships: caps.memberships === true,
    };

    const ownerUserId = biz?.ownerId || ctx.userId || null;
    const [ownerUser] = ownerUserId
      ? await ctx.coreDb
          .select({
            phoneNumber: users.phoneNumber,
            supportWhatsApp: users.supportWhatsApp,
          })
          .from(users)
          .where(eq(users.id, ownerUserId))
          .limit(1)
      : [];

    // Verificar si ya se ha vinculado un celular como scanner (auditEntries + sesión activa en webSessions)
    let scannerPaired = false;
    if (ownerUserId || biz?.id) {
      try {
        const [pairedAudit] = await ctx.coreDb
          .select({ id: auditEntries.id, userId: auditEntries.userId })
          .from(auditEntries)
          .where(
            and(
              eq(auditEntries.action, "MOBILE_SCANNER_PAIRED"),
              biz?.id ? eq(auditEntries.resourceId, biz.id) : eq(auditEntries.userId, String(ownerUserId))
            )
          )
          .orderBy(desc(auditEntries.createdAt))
          .limit(1);
        if (pairedAudit) {
          const targetSessionUserId = pairedAudit.userId || ownerUserId;
          if (targetSessionUserId) {
            const [activeSession] = await ctx.coreDb
              .select({ id: webSessions.id })
              .from(webSessions)
              .where(
                and(
                  eq(webSessions.userId, targetSessionUserId),
                  gte(webSessions.expiresAt, new Date())
                )
              )
              .limit(1);
            scannerPaired = Boolean(activeSession);
          } else {
            scannerPaired = true;
          }
        }
      } catch {
        scannerPaired = false;
      }
    }

    const catRows = await ctx.restaurantDb
      .select({ catCount: sql<number>`COUNT(*)::int` })
      .from(menuCategories)
      .where(eq(menuCategories.branchId, branchId));
    const catCount = Number(catRows[0]?.catCount ?? 0);
    const items = await ctx.restaurantDb
      .select({ id: menuItems.id, name: menuItems.name, imageUrl: menuItems.imageUrl, isActive: menuItems.isActive })
      .from(menuItems)
      .where(eq(menuItems.branchId, branchId));
    const liveItems = items.filter((i) => i.isActive);
    const itemsWithPhoto = liveItems.filter((i) => (i.imageUrl || "").trim().length > 0);

    // Datos operativos de la sucursal para auto-evaluar los 7 pasos del OnboardingWizard
    const [staffRows, tablesRows, shiftsCountRows, ordersCountRows, servicesRows] = await Promise.all([
      ctx.restaurantDb
        .select({ id: staff.id, role: staff.role, pinCode: staff.pinCode })
        .from(staff)
        .where(eq(staff.branchId, branchId)),
      ctx.restaurantDb
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(tables)
        .where(eq(tables.branchId, branchId)),
      ctx.restaurantDb
        // La tabla real es "cash_shifts" (drizzle: pgTable("cash_shifts")) —
        // "cashShifts" no existe y el catch convertía el error en 0 turnos.
        .execute(sql`SELECT COUNT(*)::int AS count FROM "cash_shifts" WHERE "branchId" = ${branchId}`)
        .then((r: any) => Number((r?.rows ?? r)?.[0]?.count ?? 0))
        .catch(() => 0),
      ctx.restaurantDb
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(orders)
        .where(eq(orders.branchId, branchId)),
      features.services && biz?.id
        ? ctx.restaurantDb
            .select({ count: sql<number>`COUNT(*)::int` })
            .from(services)
            .where(eq(services.businessId, biz.id))
        : Promise.resolve([{ count: 0 }]),
    ]);

    const staffCount = staffRows.length;
    const hasAdminPin = staffRows.some(
      (s) => ["ADMIN", "MANAGER", "admin", "manager"].includes(s.role) && Boolean(s.pinCode)
    );
    const tablesCount = Number(tablesRows[0]?.count ?? 0);
    const ordersCount = Number(ordersCountRows[0]?.count ?? 0);
    const servicesCount = Number((servicesRows as Array<{ count?: number }>)[0]?.count ?? 0);

    const has = (v?: string | null) => Boolean((v || "").trim());
    const isRealAddress = (v?: string | null) =>
      has(v) && !String(v).toLowerCase().startsWith("provisionado por");
    const hasValidHours = Boolean(
      (has(biz?.activeDays) && biz?.activeDays !== "[]" && has(biz?.startTime) && has(biz?.endTime)) ||
        (biz?.verificationData && JSON.stringify(biz.verificationData).includes("activeDays"))
    );
    const rawRestRate = Number(rest?.defaultRewardRate ?? 0);
    const restPct = rawRestRate > 0 && rawRestRate < 1 ? Math.round(rawRestRate * 100) : Math.round(rawRestRate);
    const pct = Math.round(Number(biz?.rewardPercentage ?? (restPct || 10)));

    type Item = { id: string; label: string; done: boolean; href: string; level: "min" | "top"; cta: string };
    const catalogCategories = features.services ? Math.max(servicesCount, catCount) : catCount;
    const catalogItems = features.services ? Math.max(servicesCount, liveItems.length) : liveItems.length;
    const all: Item[] = [
      { id: "name", label: "Nombre del negocio", done: has(rest?.name || biz?.name), href: "/settings", level: "min", cta: "Completar nombre" },
      { id: "phone", label: "Teléfono de contacto", done: has(rest?.phone || branchRow?.phone || ownerUser?.phoneNumber || ownerUser?.supportWhatsApp), href: "/settings", level: "min", cta: "Agregar teléfono" },
      { id: "address", label: "Dirección física", done: isRealAddress(branchRow?.address) || isRealAddress(biz?.address), href: "/settings", level: "min", cta: "Agregar dirección" },
      { id: "reward", label: `% de recompensa configurado (${pct}%)`, done: pct > 0, href: "/loyalty", level: "min", cta: "Configurar %" },
      { id: "category", label: "Categoría / nicho de mercado", done: has(biz?.category), href: "/settings", level: "min", cta: "Elegir nicho" },
      {
        id: "categories",
        label: features.services
          ? `Servicios o categorías cargadas (${catalogCategories})`
          : `Categorías de menú creadas (${catCount})`,
        done: catalogCategories > 0,
        href: "/menu",
        level: "min",
        cta: features.services ? "Cargar servicios" : "Crear categorías",
      },
      {
        id: "items3",
        label: features.services
          ? `Al menos 3 servicios o productos (${catalogItems})`
          : `Al menos 3 platillos/productos (${liveItems.length})`,
        done: catalogItems >= 3,
        href: "/menu",
        level: "min",
        cta: features.services ? "Cargar servicios" : "Cargar menú",
      },
      { id: "description", label: "Descripción del negocio", done: has(biz?.description), href: "/settings", level: "top", cta: "Escribir descripción" },
      { id: "logo", label: "Logo del negocio", done: has(rest?.logoUrl || biz?.logoUrl), href: "/settings", level: "top", cta: "Subir logo" },
      ...(features.services && liveItems.length === 0
        ? []
        : [{ id: "photos", label: `Fotos en platillos (${itemsWithPhoto.length}/${liveItems.length || 0}${liveItems.length ? `, mínimo 3` : ""})`, done: liveItems.length > 0 && itemsWithPhoto.length >= Math.min(3, liveItems.length) && itemsWithPhoto.length / liveItems.length >= 0.7, href: "/menu", level: "top", cta: "Subir fotos" }] as Item[]),
      { id: "hours", label: "Horario y días de atención", done: hasValidHours, href: "/settings", level: "top", cta: "Configurar horario" },
      { id: "website", label: "Sitio web propio o Landing Rabbitty", done: has(biz?.slug), href: "https://www.rabbitty.me", level: "top", cta: "Reclamar landing" },
    ];

    // MCCE: documentación legal del afiliado y aceptación del acuerdo.
    let vData: Record<string, any> = {};
    try {
      vData = JSON.parse(biz?.verificationData || "{}");
    } catch {
      vData = {};
    }
    const legalProfile = vData.legalProfile ?? {};
    const contractSignature = vData.contractSignature ?? null;
    all.push(
      {
        id: "legal_identity",
        label: "Razón social, RFC y representante legal",
        done: Boolean(legalProfile.legalName && legalProfile.representative && legalProfile.rfc),
        href: "/settings/legal",
        level: "min",
        cta: "Completar datos legales",
      },
      {
        id: "mcce_contract",
        label: "Aceptación del acuerdo MCCE",
        done: Boolean(contractSignature),
        href: "/settings/legal",
        level: "min",
        cta: "Aceptar acuerdo",
      },
      {
        id: "mobile_auth",
        label: "Autenticación local en mobile",
        done: Boolean(contractSignature?.biometricVerified),
        href: "/settings/legal",
        level: "top",
        cta: "Completar en mobile",
      }
    );

    // Pasos operativos del OnboardingWizard adaptados al nicho/modelo del tenant.
    // Solo se incluyen los pasos aplicables (p. ej. sin mesas no pide "Menú TV y QR";
    // LITE no pide caja/POS/impresoras).
    type WizardStep = { done: boolean; detail: string; applicable: boolean };
    const wizardAll: Record<string, WizardStep> = {
      menu: {
        applicable: true,
        done: features.services
          ? servicesCount > 0 || (catCount > 0 && liveItems.length >= 3)
          : catCount > 0 && liveItems.length >= 3,
        detail: features.services
          ? `${servicesCount} servicio(s) · ${catCount} categoría(s) · ${liveItems.length} producto(s)`
          : `${catCount} categorías · ${liveItems.length} platillos activos`,
      },
      staff: {
        applicable: features.isPos,
        done: staffCount > 0,
        detail: staffCount > 0 ? `${staffCount} colaborador(es) registrado(s)` : "Sin personal registrado",
      },
      "tv-qr": {
        applicable: features.isPos && features.tables,
        done: tablesCount > 0 && (liveItems.length > 0 || servicesCount > 0),
        detail: tablesCount > 0 ? `${tablesCount} mesas listas con QR y menú TV` : "Configura tus mesas para activar QRs",
      },
      loyalty: {
        applicable: true,
        done: pct > 0,
        detail: `Cashback activo al ${pct}% en Bunz`,
      },
      "cash-cut": {
        applicable: features.isPos,
        done: hasAdminPin && shiftsCountRows > 0,
        detail: hasAdminPin
          ? shiftsCountRows > 0
            ? `PIN configurado · ${shiftsCountRows} turno(s) operado(s)`
            : "PIN listo · falta abrir primer turno en POS"
          : "Falta configurar PIN de Administrador",
      },
      sync: {
        applicable: features.isPos,
        done: ordersCount > 0 || Boolean(rest?.printerType),
        detail: ordersCount > 0
          ? `${ordersCount} orden(es) sincronizada(s) con POS${features.kitchen ? "/KDS" : ""}`
          : "Listo para recibir tu primera comanda",
      },
      academy: {
        applicable: true,
        done: false,
        detail: "Guías interactivas para tu equipo",
      },
    };
    const wizardSteps: Record<string, { done: boolean; detail: string; applicable: boolean }> = Object.fromEntries(
      Object.entries(wizardAll).filter(([, v]) => v.applicable)
    );
    const wizardApplicableIds = Object.keys(wizardSteps);

    const minItems = all.filter((i) => i.level === "min");
    const minDone = minItems.filter((i) => i.done).length;
    const topDone = all.filter((i) => i.done).length;
    const wizardValues = Object.values(wizardSteps);
    const wizardDone = wizardValues.filter((w) => w.done).length;
    const percent = Math.round(((topDone + wizardDone) / (all.length + wizardValues.length)) * 100);
    const minComplete = minDone === minItems.length;

    return {
      businessName: rest?.name || biz?.name || branchRow?.name || "Mi Negocio",
      slug: biz?.slug ?? null,
      percent,
      scannerPaired,
      minComplete,
      min: { done: minDone, total: minItems.length, items: minItems },
      top: { done: topDone, total: all.length, items: all },
      faltantes: all.filter((i) => !i.done),
      wizardSteps,
      wizardApplicableIds,
      totalWizardSteps: wizardApplicableIds.length,
      features,
    };
  }),

  getWelcomeCapSettings: godAdminProcedure.query(async ({ ctx }) => {
    const [capSetting] = await ctx.coreDb
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, "welcome_bonus_monthly_cap"))
      .limit(1);

    let capConfig: { default: number; overrides: Record<string, number> } = {
      default: 200,
      overrides: {},
    };
    if (capSetting?.value) {
      try {
        const parsed = JSON.parse(capSetting.value);
        capConfig = {
          default: Math.max(0, Number(parsed.default) || 200),
          overrides: parsed.overrides && typeof parsed.overrides === "object" ? parsed.overrides : {},
        };
      } catch {
        // keep defaults
      }
    }

    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const welcomeRows = await ctx.coreDb
      .select({
        payerSubjectId: ledgerEntries.payerSubjectId,
        amount: ledgerEntries.amountUnits,
      })
      .from(ledgerEntries)
      .where(
        and(
          sql`"idempotencyKey" LIKE 'welcome_aff_%'`,
          sql`"createdAt" >= ${monthStart.toISOString()}`
        )
      );

    const usage: Record<string, number> = {};
    for (const r of welcomeRows) {
      usage[r.payerSubjectId] = (usage[r.payerSubjectId] || 0) + Math.max(0, Number(r.amount) || 0);
    }

    const businessList = await ctx.coreDb
      .select({ id: ownedBusinesses.id, name: ownedBusinesses.name, status: ownedBusinesses.status })
      .from(ownedBusinesses);
    const nameById = new Map(businessList.map((b) => [b.id, b.name]));

    return {
      capConfig,
      usage: Object.entries(usage)
        .map(([businessId, used]) => ({
          businessId,
          businessName: nameById.get(businessId) || businessId.slice(0, 8),
          used,
          cap: capConfig.overrides[businessId] ?? capConfig.default,
        }))
        .sort((a, b) => b.used - a.used)
        .slice(0, 15),
    };
  }),

  setWelcomeCapSettings: godAdminProcedure
    .input(
      z.object({
        default: z.number().min(0).max(100000),
        overrides: z.record(z.string(), z.number().min(0).max(100000)).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const clean = {
        default: Math.round(input.default),
        overrides: {} as Record<string, number>,
      };
      for (const [bizId, cap] of Object.entries(input.overrides || {})) {
        const n = Math.round(cap);
        if (bizId && n > 0) clean.overrides[bizId] = n;
      }
      const [existing] = await ctx.coreDb
        .select()
        .from(systemSettings)
        .where(eq(systemSettings.key, "welcome_bonus_monthly_cap"))
        .limit(1);
      if (existing) {
        await ctx.coreDb
          .update(systemSettings)
          .set({ value: JSON.stringify(clean), updatedAt: new Date() })
          .where(eq(systemSettings.key, "welcome_bonus_monthly_cap"));
      } else {
        await ctx.coreDb
          .insert(systemSettings)
          .values({ key: "welcome_bonus_monthly_cap", value: JSON.stringify(clean) });
      }
      await ctx.coreDb.insert(auditEntries).values({
        userId: String(ctx.userId || "god_admin"),
        action: "WELCOME_BONUS_CAP_UPDATED",
        resource: "systemSettings",
        resourceId: "welcome_bonus_monthly_cap",
        details: JSON.stringify(clean),
      });
      return { success: true, capConfig: clean };
    }),

  getLegalProfile: protectedProcedure.query(async ({ ctx }) => {
    const restaurantId = await resolveRestaurantId(ctx);
    if (!restaurantId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Sucursal no resuelta" });
    const [rest] = await ctx.restaurantDb
      .select({ businessId: restaurants.businessId })
      .from(restaurants)
      .where(eq(restaurants.id, restaurantId))
      .limit(1);
    const [biz] = rest?.businessId
      ? await ctx.coreDb
          .select({
            id: ownedBusinesses.id,
            name: ownedBusinesses.name,
            category: ownedBusinesses.category,
            address: ownedBusinesses.address,
            verificationData: ownedBusinesses.verificationData,
          })
          .from(ownedBusinesses)
          .where(eq(ownedBusinesses.id, rest.businessId))
          .limit(1)
      : [];
    let data: Record<string, any> = {};
    try {
      data = JSON.parse(biz?.verificationData || "{}");
    } catch {
      data = {};
    }
    return {
      businessId: rest?.businessId ?? null,
      businessName: biz?.name ?? null,
      category: biz?.category ?? null,
      address: biz?.address ?? null,
      legalProfile: data.legalProfile ?? null,
      contractSignature: data.contractSignature ?? null,
    };
  }),

  updateLegalProfile: protectedProcedure
    .input(
      z.object({
        legalName: z.string().min(2).max(200),
        rfc: z.string().min(10).max(20),
        representative: z.string().min(3).max(120),
        representativePosition: z.string().max(80).optional(),
        address: z.string().max(300).optional(),
        phone: z.string().max(30).optional(),
        email: z.string().email().max(120).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const restaurantId = await resolveRestaurantId(ctx);
      if (!restaurantId) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Sucursal no resuelta" });
      const [rest] = await ctx.restaurantDb
        .select({ businessId: restaurants.businessId })
        .from(restaurants)
        .where(eq(restaurants.id, restaurantId))
        .limit(1);
      if (!rest?.businessId) throw new TRPCError({ code: "NOT_FOUND", message: "Negocio no encontrado" });

      const [biz] = await ctx.coreDb
        .select({ verificationData: ownedBusinesses.verificationData })
        .from(ownedBusinesses)
        .where(eq(ownedBusinesses.id, rest.businessId))
        .limit(1);

      let data: Record<string, any> = {};
      try {
        data = JSON.parse(biz?.verificationData || "{}");
      } catch {
        data = {};
      }
      data.legalProfile = { ...input, updatedAt: new Date().toISOString() };

      await ctx.coreDb
        .update(ownedBusinesses)
        .set({ verificationData: JSON.stringify(data) })
        .where(eq(ownedBusinesses.id, rest.businessId));

      return { ok: true };
    }),

  /** Estado de recuperación: tasa vigente, pendiente, propuesta abierta e historial. */
  getRecovery: protectedProcedure.query(async ({ ctx }) => {
    const affiliateId = await resolveAffiliateId(ctx);
    const [account] = await ctx.coreDb
      .select()
      .from(merchantCapacityAccounts)
      .where(eq(merchantCapacityAccounts.affiliateId, affiliateId))
      .limit(1);

    const terms = await getOrCreateTerms(ctx.coreDb, affiliateId);
    const proposals = await listRecoveryProposals(ctx.coreDb, affiliateId, 24);
    const pending = proposals.find((p: any) => p.status === "PENDING") ?? null;

    return {
      affiliateId,
      mode: recoveryMode(),
      engineMode: process.env.RABBITTY_MCCE_MODE ?? "shadow",
      account: account
        ? {
            status: account.status,
            authorizedTotal: account.authorizedTotal,
            provisioned: account.provisioned,
            available: account.available,
            committed: account.committed,
            creditOutstanding: account.creditOutstanding,
            creditDisbursed: account.creditDisbursed,
            creditRepaid: account.creditRepaid,
            coverageDays: account.coverageDays,
            sandbox: account.sandbox,
          }
        : null,
      terms: terms
        ? {
            targetMonths: terms.targetMonths,
            minCoverageDays: terms.minCoverageDays,
            rateMin: terms.rateMin,
            rateMax: terms.rateMax,
            status: terms.status,
          }
        : null,
      pending,
      proposals,
    };
  }),

  /** Acepta una propuesta. En shadow registra conformidad; en dual/enforce aplica. */
  acceptRecovery: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        acceptedName: z.string().min(3).max(160),
        userAgent: z.string().max(400).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const affiliateId = await resolveAffiliateId(ctx);
      const result = await acceptRecoveryProposal(ctx.coreDb, {
        id: input.id,
        affiliateId,
        actor: String(ctx.userId ?? "affiliate"),
        evidence: {
          method: "name_checkbox",
          acceptedName: input.acceptedName,
          userAgent: input.userAgent ?? null,
          contractVersion: "2026.11-v1.2",
        },
      });
      if (!result.ok) {
        throw new TRPCError({ code: "BAD_REQUEST", message: result.error ?? "No se pudo aceptar" });
      }
      return result;
    }),

  /** Rechaza una propuesta: no se descuenta nada. */
  rejectRecovery: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const affiliateId = await resolveAffiliateId(ctx);
      const result = await rejectRecoveryProposal(ctx.coreDb, {
        id: input.id,
        affiliateId,
        actor: String(ctx.userId ?? "affiliate"),
      });
      if (!result.ok) {
        throw new TRPCError({ code: "BAD_REQUEST", message: result.error ?? "No se pudo rechazar" });
      }
      return result;
    }),
});

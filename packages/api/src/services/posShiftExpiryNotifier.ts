import { eq } from "drizzle-orm";
import {
  notificationsOutbox,
  posShiftNotices,
  users,
} from "@rabbitty/database-core/schema";
import type { getCoreDb, getRestaurantDb } from "../db";
import { listExpiringPosShifts } from "./posShiftRenewal";

type CoreDb = ReturnType<typeof getCoreDb>;
type RestaurantDb = ReturnType<typeof getRestaurantDb>;

/**
 * Avisos proactivos de vencimiento de turno POS.
 *
 * Se ejecuta desde el scheduler interno del admin. Es idempotente: por cada
 * turno + fecha de expiración + umbral se encola UNA fila en
 * `notifications_outbox` (dedupeKey UNIQUE). Si el turno se renueva, la nueva
 * `expiresAt` genera una llave distinta y por tanto un aviso nuevo.
 *
 * El worker del miniapp (`processOutboxBatch`) es quien materializa los tres
 * canales: in-app (`notifications`), push (APNs/FCM) y email (Resend). Aquí NO
 * se inserta in-app para no duplicar la campana.
 *
 * Solo se avisa de turnos renovables (owner real, terminal activa, negocio no
 * sandbox, no vencido hace más de 24 h). Un turno que ya no se puede renovar no
 * debe generar una notificación que termine en un 409.
 */

const THRESHOLDS = [
  { kind: "8h", hours: 8 },
  { kind: "2h", hours: 2 },
  { kind: "30m", hours: 0.5 },
] as const;

type Threshold = (typeof THRESHOLDS)[number];

function fmtRemaining(expiresAt: Date | null, now: Date): string {
  if (!expiresAt) return "pronto";
  const ms = expiresAt.getTime() - now.getTime();
  if (ms <= 0) return "en cualquier momento";
  const totalMin = Math.max(1, Math.round(ms / 60_000));
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function noticeDedupe(sessionId: string, expiresAt: Date, kind: string): string {
  // La fecha de expiración entra en la llave: una renovación crea un aviso nuevo.
  return `pos-shift:${kind}:${sessionId}:${expiresAt.toISOString()}`;
}

/**
 * Selecciona el umbral más ajustado (el más pequeño) que ya se cruzó.
 */
function pickThreshold(remainingMs: number): Threshold | null {
  // El aviso que toca es el umbral MÁS ESTRECHO que ya se cruzó: con 1.5 h
  // restantes es "2h", no "8h". Antes se tomaba el primero de la lista (siempre
  // 8h) y la dedupe por tipo bloqueaba 2h y 30m para siempre.
  let chosen: Threshold | null = null;
  for (const t of THRESHOLDS) {
    if (remainingMs <= t.hours * 3_600_000 && (!chosen || t.hours < chosen.hours)) chosen = t;
  }
  return chosen;
}

export async function notifyExpiringPosShifts(
  coreDb: CoreDb,
  restaurantDb: RestaurantDb,
  now = new Date(),
): Promise<{ scanned: number; notified: number; skipped: number }> {
  const candidates = await listExpiringPosShifts(coreDb, restaurantDb, 8);
  let notified = 0;
  let skipped = 0;

  for (const shift of candidates) {
    if (!shift.expiresAt || !shift.ownerId || !shift.canRenew) {
      skipped += 1;
      continue;
    }

    // Aislamiento por turno: un dato corrupto de un tenant no debe impedir que
    // los demás reciban su aviso en este ciclo.
    try {
      const remainingMs = shift.expiresAt.getTime() - now.getTime();
      if (remainingMs <= 0) {
        skipped += 1;
        continue;
      }

      const threshold = pickThreshold(remainingMs);
      if (!threshold) {
        skipped += 1;
        continue;
      }

      // El owner debe seguir existiendo; el email es opcional (sin email el
      // worker igual entrega in-app/push).
      const [owner] = await coreDb
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, shift.ownerId))
        .limit(1);
      if (!owner) {
        skipped += 1;
        continue;
      }

      const remaining = fmtRemaining(shift.expiresAt, now);
      const title = "Turno POS por vencer";
      const message =
        `El turno de ${shift.staffName} en ${shift.terminalName}` +
        `${shift.businessName ? ` (${shift.businessName})` : ""} vence en ${remaining}. ` +
        `Puedes renovarlo con un clic autorizando la extensión.`;
      const route = `/business/pos-shifts?session=${encodeURIComponent(shift.sessionId)}`;
      const expiresIso = shift.expiresAt.toISOString();
      const dedupeKey = noticeDedupe(shift.sessionId, shift.expiresAt, threshold.kind);

      // Orden correcto: primero el outbox (la fuente real del envío). Si la fila
      // ya existe, el UNIQUE la descarta y no se marca nada. Si el insert falla,
      // la excepción sube y el scheduler reintenta en el siguiente ciclo.
      const enqueued = await coreDb
        .insert(notificationsOutbox)
        .values({
          userId: shift.ownerId,
          type: "SYSTEM",
          title,
          message,
          route,
          dedupeKey,
          priority: threshold.kind === "30m" ? "high" : "normal",
          data: {
            channel: "apns",
            emailSubject: `${title}: ${shift.terminalName}`,
            transactionalEmail: true,
            posShift: {
              sessionId: shift.sessionId,
              terminalId: shift.terminalId,
              terminalName: shift.terminalName,
              staffName: shift.staffName,
              businessName: shift.businessName,
              expiresAt: expiresIso,
              threshold: threshold.kind,
            },
          },
        })
        .onConflictDoNothing({ target: notificationsOutbox.dedupeKey })
        .returning({ id: notificationsOutbox.id });

      if (enqueued.length === 0) {
        skipped += 1;
        continue;
      }

      // Bitácora del aviso. Best-effort: si falla, el outbox ya está encolado y
      // el dedupeKey sigue evitando duplicados en la siguiente corrida.
      try {
        await coreDb
          .insert(posShiftNotices)
          .values({
            sessionId: shift.sessionId,
            kind: threshold.kind,
            channel: "outbox",
            dedupeKey,
          })
          .onConflictDoNothing({ target: posShiftNotices.dedupeKey });
      } catch (e) {
        console.warn(
          "[POS_SHIFT_NOTICE] aviso encolado pero sin bitácora",
          shift.sessionId,
          e instanceof Error ? e.message : e,
        );
      }

      notified += 1;
    } catch (e) {
      skipped += 1;
      console.warn(
        "[POS_SHIFT_NOTICE] no se pudo avisar del turno",
        shift.sessionId,
        e instanceof Error ? e.message : e,
      );
    }
  }

  return { scanned: candidates.length, notified, skipped };
}

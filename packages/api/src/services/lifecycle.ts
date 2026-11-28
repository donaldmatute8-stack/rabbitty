import { and, eq, inArray, sql } from "drizzle-orm";
import { randomBytes, randomUUID, createHash } from "crypto";
import {
  lifecycleJourneys,
  lifecycleRuns,
  lifecycleSteps,
  notificationsOutbox,
} from "@rabbitty/database-core/schema";
import { canSendEngagement } from "./notificationPacing";

/**
 * ── Motor de ciclo de vida ─────────────────────────────────────────────────
 *
 * Cada journey tiene pasos con `offsetHours` desde la entrada del usuario:
 *   · RABBITTER      → users.createdAt
 *   · BUSINESS       → ownedBusinesses.createdAt (APROBADO)
 *
 * Un paso vence cuando entryAt + offset <= now. El worker:
 *   1) respeta horario local (9:00–20:00 America/Mexico_City),
 *   2) respeta el presupuesto de atención (1 engagement / 20 h),
 *   3) inserta en notifications_outbox (in-app + push + email opt-in),
 *   4) registra lifecycle_runs con dedupe único.
 *
 * No manda nada a sandbox. No duplica: la dedupe es por step+user.
 */

type Db = any;

export interface LifecycleRunStats {
  journeys: number;
  steps: number;
  sent: number;
  deferredQuietHours: boolean;
  skippedFrequency: number;
  skippedExisting: number;
  failed: number;
}

function localHour(timeZone = "America/Mexico_City"): number {
  try {
    const hour = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      hour12: false,
    }).format(new Date());
    return Number(hour) % 24;
  } catch {
    return 12;
  }
}

function isQuietHour(): boolean {
  const h = localHour();
  return h < 9 || h >= 20;
}

async function eligibleUsers(
  db: Db,
  journey: { key: string; audience: string; entryEvent: string; createdAt: Date },
  step: { id: string; offsetHours: number },
  limit: number,
): Promise<Array<{ id: string; entryAt: string }>> {
  const offset = Math.max(0, Number(step.offsetHours) || 0);

  if (journey.entryEvent === "WINBACK") {
    const onlyConsumers = journey.audience === "RABBITTER";
    const res = await db.execute(sql`
      SELECT u."id" AS id, ${journey.createdAt.toISOString()}::timestamp AS "entryAt"
        FROM "users" u
       WHERE COALESCE(u."sandbox", false) = false
         AND u."createdAt" < ${journey.createdAt.toISOString()}
         AND (u."lastActiveAt" IS NULL OR u."lastActiveAt" < now() - interval '30 days')
         -- No gastar winback en cuentas internas de Rabbitty.
         AND (u."email" IS NULL OR u."email" NOT ILIKE '%@rabbitty.me')
         ${onlyConsumers ? sql`AND NOT EXISTS (
           SELECT 1 FROM "ownedBusinesses" b WHERE b."ownerId" = u."id"
         )` : sql``}
         AND NOT EXISTS (
           SELECT 1 FROM "lifecycle_runs" r
            WHERE r."userId" = u."id" AND r."stepId" = ${step.id}
         )
       ORDER BY u."createdAt" ASC
       LIMIT ${limit}
    `);
    return (res?.rows ?? res ?? []) as Array<{ id: string; entryAt: string }>;
  }

  if (journey.audience === "BUSINESS" || journey.entryEvent === "BUSINESS_APPROVED") {
    const res = await db.execute(sql`
      SELECT u."id" AS id, MIN(b."createdAt") AS "entryAt"
        FROM "users" u
        JOIN "ownedBusinesses" b ON b."ownerId" = u."id"
       WHERE COALESCE(u."sandbox", false) = false
         AND b."status" IN ('APPROVED','VERIFIED')
         AND b."createdAt" <= now() - (${offset} * interval '1 hour')
         AND b."createdAt" >= ${journey.createdAt.toISOString()}
         AND NOT EXISTS (
           SELECT 1 FROM "lifecycle_runs" r
            WHERE r."userId" = u."id" AND r."stepId" = ${step.id}
         )
       GROUP BY u."id"
       ORDER BY MIN(b."createdAt") ASC
       LIMIT ${limit}
    `);
    return (res?.rows ?? res ?? []) as Array<{ id: string; entryAt: string }>;
  }

  // RABBITTER / ALL: consumidores (sin negocio propio aprobado).
  const res = await db.execute(sql`
    SELECT u."id" AS id, u."createdAt" AS "entryAt"
      FROM "users" u
     WHERE COALESCE(u."sandbox", false) = false
       AND u."createdAt" <= now() - (${offset} * interval '1 hour')
       AND u."createdAt" >= ${journey.createdAt.toISOString()}
       AND NOT EXISTS (
         SELECT 1 FROM "ownedBusinesses" b
          WHERE b."ownerId" = u."id" AND b."status" IN ('APPROVED','VERIFIED')
       )
       AND NOT EXISTS (
         SELECT 1 FROM "lifecycle_runs" r
          WHERE r."userId" = u."id" AND r."stepId" = ${step.id}
       )
     ORDER BY u."createdAt" ASC
     LIMIT ${limit}
  `);
  return (res?.rows ?? res ?? []) as Array<{ id: string; entryAt: string }>;
}

function variantFor(userId: string, step: { key: string; abSplit?: number | null }): "A" | "B" {
  const split = Math.max(0, Math.min(100, Number(step.abSplit ?? 0)));
  if (split <= 0) return "A";
  const hash = createHash("sha1").update(`${userId}:${step.key}`).digest();
  return (hash[0] ?? 0) % 100 < split ? "B" : "A";
}

export async function runLifecycle(
  db: Db,
  options: { limitPerStep?: number; ignoreQuietHours?: boolean } = {},
): Promise<LifecycleRunStats> {
  const limit = Math.min(100, Math.max(1, options.limitPerStep ?? 40));
  const stats: LifecycleRunStats = {
    journeys: 0,
    steps: 0,
    sent: 0,
    deferredQuietHours: false,
    skippedFrequency: 0,
    skippedExisting: 0,
    failed: 0,
  };

  if (!options.ignoreQuietHours && isQuietHour()) {
    stats.deferredQuietHours = true;
    return stats;
  }

  const journeys = await db
    .select()
    .from(lifecycleJourneys)
    .where(eq(lifecycleJourneys.active, true));
  stats.journeys = journeys.length;
  if (journeys.length === 0) return stats;

  const steps = await db
    .select()
    .from(lifecycleSteps)
    .where(and(
      eq(lifecycleSteps.active, true),
      inArray(lifecycleSteps.journeyId, journeys.map((j: { id: string }) => j.id)),
    ));
  stats.steps = steps.length;

  for (const journey of journeys) {
    const journeySteps = steps.filter((s: { journeyId: string }) => s.journeyId === journey.id);
    for (const step of journeySteps) {
      let users: Array<{ id: string; entryAt: string }> = [];
      try {
        users = await eligibleUsers(db, journey, step, limit);
      } catch (err) {
        stats.failed += 1;
        console.error("[LIFECYCLE] eligibleUsers falló:", journey.key, step.key, err);
        continue;
      }

      for (const user of users) {
        const dedupeKey = `lifecycle:${journey.key}:${step.key}:${user.id}`;
        try {
          const [existing] = await db
            .select({ id: lifecycleRuns.id })
            .from(lifecycleRuns)
            .where(eq(lifecycleRuns.dedupeKey, dedupeKey))
            .limit(1);
          if (existing) {
            stats.skippedExisting += 1;
            continue;
          }

          const variant = variantFor(user.id, step);
          const offsetHours = variant === "B" && step.offsetHoursB != null
            ? Number(step.offsetHoursB)
            : Number(step.offsetHours);
          const emailSubject = variant === "B"
            ? (step.emailSubjectB || step.emailSubject || step.title)
            : (step.emailSubject || step.title);

          // La bienvenida transaccional no compite con el presupuesto de marketing.
          if (!step.transactionalEmail) {
            const canSend = await canSendEngagement(db, user.id, 20);
            if (!canSend) {
              stats.skippedFrequency += 1;
              continue;
            }
          }

          const runId = randomUUID();
          const unsubscribeToken = randomBytes(18).toString("hex");
          const scheduledAt = new Date(new Date(user.entryAt).getTime() + offsetHours * 3_600_000);

          await db
            .insert(notificationsOutbox)
            .values({
              userId: user.id,
              type: "LIFECYCLE",
              title: step.title,
              message: step.message,
              route: step.route ?? null,
              data: {
                channel: "apns",
                journeyKey: journey.key,
                stepKey: step.key,
                category: step.category,
                variant,
                lifecycleRunId: runId,
                unsubscribeToken,
                emailSubject,
                transactionalEmail: Boolean(step.transactionalEmail),
              },
              dedupeKey,
              priority: "normal",
            })
            .onConflictDoNothing({ target: notificationsOutbox.dedupeKey });

          await db
            .insert(lifecycleRuns)
            .values({
              id: runId,
              userId: user.id,
              journeyId: journey.id,
              stepId: step.id,
              status: "SENT",
              channel: "in_app+push+email",
              scheduledAt,
              sentAt: new Date(),
              variant,
              unsubscribeToken,
              dedupeKey,
            })
            .onConflictDoNothing({ target: lifecycleRuns.dedupeKey });

          stats.sent += 1;
        } catch (err) {
          stats.failed += 1;
          console.error("[LIFECYCLE] envío falló:", dedupeKey, err);
          try {
            await db
              .insert(lifecycleRuns)
              .values({
                userId: user.id,
                journeyId: journey.id,
                stepId: step.id,
                status: "FAILED",
                channel: "in_app+push+email",
                scheduledAt: new Date(new Date(user.entryAt).getTime() + Number(step.offsetHours) * 3_600_000),
                reason: err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300),
                dedupeKey,
              })
              .onConflictDoNothing({ target: lifecycleRuns.dedupeKey });
          } catch {
            /* noop */
          }
        }
      }
    }
  }

  return stats;
}

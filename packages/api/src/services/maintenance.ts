import { lt } from "drizzle-orm";
import { getCoreDb } from "../db";
import { auditEntries, webSessions } from "@rabbitty/database-core/schema";

/**
 * Mantenimiento de bajo riesgo.
 *
 * Borra sesiones web expiradas hace más de `days`. Medido el 2026-12-10:
 * 1.118 de 1.133 filas estaban expiradas. No toca auditoría ni datos de negocio.
 */
export async function cleanupExpiredSessions(days = 7): Promise<number> {
  const db = getCoreDb();
  const cutoff = new Date(Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000);
  const removed = await db
    .delete(webSessions)
    .where(lt(webSessions.expiresAt, cutoff))
    .returning({ id: webSessions.id });
  return removed.length;
}

/** Marcador de auditoría para que el monitor sepa que el mantenimiento corrió. */
export async function recordMaintenanceRun(details: Record<string, unknown>): Promise<void> {
  const db = getCoreDb();
  await db.insert(auditEntries).values({
    userId: null,
    action: 'MAINTENANCE_RUN',
    resource: 'cron',
    resourceId: 'maintenance',
    details: JSON.stringify(details),
  });
}

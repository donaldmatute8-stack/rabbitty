/**
 * ── Informe semanal de operación (seguridad · eficiencia · sistema) ──────────
 *
 * Los avisos de `ops-health` reaccionan cuando algo cambia de estado; esto es
 * lo complementario: un resumen periódico para saber que "sigue todo igual de
 * sano" sin entrar al panel. Se manda por `@RabbittyOps_Bot`.
 *
 * Cuándo: una vez por semana, lunes 09:00 America/Mexico_City. Si el ciclo de
 * ese lunes no corrió (admin caído o reinicio), se manda en el primer ciclo
 * posterior de la misma semana (mecanismo de recuperación).
 *
 * Dedupe: `auditEntries` con `action='OPS_REPORT_SENT'` y
 * `resourceId='weekly:<ISO-week>'`. Un reinicio no duplica el informe.
 *
 * Nunca lanza: el planificador no puede caerse por un informe.
 */

import { sendOpsTelegram } from "./ops-telegram";

export type ReportInvariant = {
  metric: string;
  status: "ok" | "warn" | "critical";
  detail?: string;
};

type CoreDb = { execute: (q: any) => Promise<unknown> };

function rowsOf(res: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(res)) return res as Array<Record<string, unknown>>;
  const r = res as { rows?: Array<Record<string, unknown>> };
  return r?.rows ?? [];
}

const MX_OFFSET_MS = 6 * 3600_000; // America/Mexico_City sin horario de verano

/** Fecha local de México desplazada a UTC para leer día/hora sin Intl. */
function mx(now: Date): Date {
  return new Date(now.getTime() - MX_OFFSET_MS);
}

/** Clave ISO de la semana (p. ej. 2026-W52) calculada en hora de México. */
export function isoWeekKey(now: Date): string {
  const d = mx(now);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * ¿Toca mandar el informe? Lunes desde las 09:00 hora de México, o cualquier
 * día posterior de la misma semana si el lunes no hubo ciclo (catch-up).
 */
export function isWeeklyReportDue(now: Date): boolean {
  const l = mx(now);
  const day = l.getUTCDay(); // 0 dom … 6 sáb
  const minutes = l.getUTCHours() * 60 + l.getUTCMinutes();
  if (day === 1) return minutes >= 9 * 60;
  return day !== 1;
}

function icon(status: ReportInvariant["status"]): string {
  if (status === "critical") return "🔴";
  if (status === "warn") return "🟠";
  return "🟢";
}

const LABELS: Record<string, string> = {
  admin_2fa: "2FA admins de tenant",
  admin_totp_missing: "Admins sin TOTP",
  admin_new_ips_24h: "IPs nuevas de admin (24 h)",
  sessions_old: "Sesiones vencidas sin limpiar",
  telegram_bot: "Canal de Telegram",
  neon_config: "Neon (configuración)",
  db_size_mb: "Tamaño de la base",
  db_connections: "Conexiones a la base",
  backup_age_hours: "Respaldo S3",
  app_health: "App / API",
  app_cliente_config: "Configuración de la app",
  db_core: "Base core",
  db_restaurant: "Base restaurant",
  ledger_gap_7d: "Bunz sin asiento",
  open_cash_shifts: "Turnos de caja abiertos",
  stale_cash_shifts: "Turnos de caja viejos",
  sales_recent: "Ventas recientes",
  notifications_backlog: "Notificaciones atascadas",
  maintenance_age_hours: "Mantenimiento",
  tienda_agotados: "Productos agotados",
};

const GROUPS: Array<{ title: string; metrics: string[] }> = [
  { title: "SEGURIDAD", metrics: ["admin_2fa", "admin_totp_missing", "admin_new_ips_24h", "sessions_old", "telegram_bot"] },
  { title: "EFICIENCIA", metrics: ["db_size_mb", "db_connections", "backup_age_hours", "neon_config"] },
  { title: "SISTEMA", metrics: ["app_health", "app_cliente_config", "db_core", "db_restaurant", "ledger_gap_7d", "open_cash_shifts", "stale_cash_shifts", "sales_recent", "notifications_backlog", "maintenance_age_hours", "tienda_agotados"] },
];

function line(inv: ReportInvariant): string {
  const name = LABELS[inv.metric] ?? inv.metric;
  const detail = inv.detail ? ` — ${inv.detail}` : "";
  return `${icon(inv.status)} ${name}${detail}`;
}

/** Construye el texto del informe (pura, para poder probarla sin Telegram). */
export function buildWeeklyReport(period: string, invariants: ReportInvariant[]): string {
  const byMetric = new Map(invariants.map((i) => [i.metric, i]));
  const lines: string[] = [`<b>Informe semanal de operación · ${period}</b>`];
  for (const group of GROUPS) {
    lines.push("", `<b>${group.title}</b>`);
    for (const metric of group.metrics) {
      const inv = byMetric.get(metric);
      if (inv) lines.push(line(inv));
    }
  }
  const bad = invariants.filter((i) => i.status !== "ok").length;
  lines.push("", bad === 0 ? "Sin pendientes críticos ni avisos abiertos." : `${bad} aviso(s) abierto(s); el detalle está en el panel.`);
  return lines.join("\n").slice(0, 4000);
}

/** Envía el informe si toca y no se mandó para esta semana. */
export async function runWeeklyOpsReport(
  coreDb: CoreDb,
  invariants: ReportInvariant[],
  now: Date = new Date(),
): Promise<{ sent: boolean; period?: string; reason?: string }> {
  if (invariants.length === 0) return { sent: false, reason: "sin invariantes" };
  if (!isWeeklyReportDue(now)) return { sent: false, reason: "aún no toca" };

  const period = isoWeekKey(now);
  const resourceId = `weekly:${period}`;

  try {
    const { sql } = await import("drizzle-orm");
    const already = rowsOf(
      await coreDb.execute(
        sql`select 1 from "auditEntries"
             where "action" = 'OPS_REPORT_SENT' and "resourceId" = ${resourceId}
             limit 1`,
      ),
    );
    if (already.length) return { sent: false, period, reason: "ya enviado esta semana" };

    const ok = await sendOpsTelegram(buildWeeklyReport(period, invariants));
    if (!ok) return { sent: false, period, reason: "telegram falló" };

    await coreDb.execute(
      sql`insert into "auditEntries" ("action", "resource", "resourceId", "details")
          values ('OPS_REPORT_SENT', 'ops-report', ${resourceId}, ${`sentAt ${now.toISOString()}`})`,
    );
    console.log(`[ops-reports] informe semanal enviado: ${period}`);
    return { sent: true, period };
  } catch (e) {
    console.warn("[ops-reports] falló el informe semanal:", e instanceof Error ? e.message : e);
    return { sent: false, period, reason: "error" };
  }
}

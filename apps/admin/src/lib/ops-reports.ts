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

export type WeeklyBusinessReport = {
  lines: string[];
  decisions: string[];
};

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function moneyMx(n: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n);
}

/** Métricas de producto/negocio de los últimos 7 días, solo lectura y tolerante a fallos. */
export async function collectWeeklyBusiness(
  coreDb: CoreDb,
  invariants: ReportInvariant[],
): Promise<WeeklyBusinessReport> {
  try {
    const { sql } = await import("drizzle-orm");
    const core = rowsOf(
      await coreDb.execute(
        sql.raw(`select
          (select count(*)::int from "users" where "createdAt" >= now() - interval '7 days') as new_users,
          (select count(*)::int from "users" where "createdAt" >= now() - interval '14 days' and "createdAt" < now() - interval '7 days') as prev_users,
          (select count(*)::int from "users" where "lastActiveAt" >= now() - interval '7 days') as active_users,
          (select count(*)::int from "ownedBusinesses" where status in ('APPROVED','ACTIVE','VERIFIED')) as active_biz,
          (select count(*)::int from "ownedBusinesses" where status in ('PENDING','UNDER_REVIEW')) as pending_biz,
          (select count(*)::int from "pendingVaults" where "createdAt" >= now() - interval '7 days') as welcome_leads,
          (select count(*)::int from niche_requests where "createdAt" >= now() - interval '7 days') as niche_leads,
          (select count(*)::int from messages where "createdAt" >= now() - interval '7 days' and metadata->>'channel' = 'WHATSAPP') as wa_msgs,
          (select count(*)::int from "auditEntries" where action = 'WHATSAPP_TEMPLATE_SENT' and "createdAt" >= now() - interval '7 days') as wa_templates
        `),
      ),
    )[0] ?? {};

    let waClicks = 0;
    let bunzyClicks = 0;
    try {
      const tr = rowsOf(
        await coreDb.execute(
          sql.raw(`select
            coalesce(sum(case when campaign_ref like 'wa:%' then 1 else 0 end), 0)::int as wa_clicks,
            coalesce(sum(case when campaign_ref like 'wa:bunzy%' then 1 else 0 end), 0)::int as bunzy_clicks
          from qr_telemetry_events
          where created_at >= now() - interval '7 days'`),
        ),
      )[0] ?? {};
      waClicks = num(tr.wa_clicks);
      bunzyClicks = num(tr.bunzy_clicks);
    } catch { /* tabla aún no existe */ }

    let orders7 = 0;
    let rev7 = 0;
    let ordersPrev = 0;
    let revPrev = 0;
    try {
      const { getRestaurantDb } = await import("@rabbitty/api/db");
      const restaurantDb = getRestaurantDb() as unknown as CoreDb;
      const rr = rowsOf(
        await restaurantDb.execute(
          sql.raw(`select
            count(*) filter (where "createdAt" >= now() - interval '7 days')::int as orders7,
            coalesce(sum(total) filter (where "createdAt" >= now() - interval '7 days'), 0) as rev7,
            count(*) filter (where "createdAt" >= now() - interval '14 days' and "createdAt" < now() - interval '7 days')::int as orders_prev,
            coalesce(sum(total) filter (where "createdAt" >= now() - interval '14 days' and "createdAt" < now() - interval '7 days'), 0) as rev_prev
          from orders`),
        ),
      )[0] ?? {};
      orders7 = num(rr.orders7);
      rev7 = num(rr.rev7);
      ordersPrev = num(rr.orders_prev);
      revPrev = num(rr.rev_prev);
    } catch { /* DB restaurant no disponible */ }

    const newUsers = num(core.new_users);
    const prevUsers = num(core.prev_users);
    const activeUsers = num(core.active_users);
    const activeBiz = num(core.active_biz);
    const pendingBiz = num(core.pending_biz);
    const welcomeLeads = num(core.welcome_leads);
    const nicheLeads = num(core.niche_leads);
    const waMsgs = num(core.wa_msgs);
    const waTemplates = num(core.wa_templates);

    const lines = [
      `· Usuarios: ${activeUsers} activos · ${newUsers} nuevos (semana previa ${prevUsers})`,
      `· Negocios: ${activeBiz} activos · ${pendingBiz} pendientes`,
      `· Pedidos: ${orders7} (${moneyMx(rev7)}) vs semana previa ${ordersPrev} (${moneyMx(revPrev)})`,
      `· Landing/WhatsApp: ${welcomeLeads} bono bienvenida · ${nicheLeads} nichos · ${waMsgs} mensajes WA · ${waTemplates} plantillas WA · ${waClicks} clics /wa (${bunzyClicks} perfil Bunzy)`,
    ];

    const decisions: string[] = [];
    try {
      const { getGscWeeklyReport } = await import("./gsc-report");
      const gsc = await getGscWeeklyReport();
      if (!gsc.configured) {
        lines.push("· GSC: NOT_CONFIGURED (falta service account en rabbitty-admin)");
      } else if (gsc.error) {
        lines.push(`· GSC: error (${gsc.error})`);
      } else if (gsc.current && gsc.previous) {
        const pct = (a: number, b: number) => (b > 0 ? `${Math.round(((a - b) / b) * 100)}%` : "—");
        lines.push(
          `· GSC (${gsc.siteUrl}): ${gsc.current.clicks} clics · ${gsc.current.impressions} impresiones · CTR ${(gsc.current.ctr * 100).toFixed(1)}% · pos ${gsc.current.position.toFixed(1)} (vs ${gsc.previous.clicks} clics / ${gsc.previous.impressions} imp; clics ${pct(gsc.current.clicks, gsc.previous.clicks)})`,
        );
        const top = (gsc.topQueries || []).slice(0, 3).map((q) => `"${q.query}" (${q.clicks} clics)`);
        if (top.length > 0) lines.push(`· Top queries GSC: ${top.join(" · ")}`);
        if (gsc.current.impressions === 0) {
          decisions.push("GSC sin impresiones en la ventana: revisar indexación, contenido y sitemap.");
        } else if (gsc.current.ctr < 0.02 && gsc.current.impressions > 100) {
          decisions.push("CTR bajo en GSC: mejorar títulos/descripciones y revisar queries con impresiones.");
        }
      }
    } catch { /* GSC opcional */ }
    try {
      const { evaluateAdsReadiness, formatAdsReadiness } = await import("./ads-readiness");
      const ads = await evaluateAdsReadiness(coreDb);
      lines.push(...formatAdsReadiness(ads));
      if (ads.ready) {
        decisions.push("Gate de Ads pagados LISTO: evaluar piloto controlado de Google Ads (ver Docs/OPS/ESTRATEGIA-ADS-Y-MEDICION.md). La pauta no se activa sola.");
      }
    } catch { /* gate de Ads opcional */ }
    if (newUsers === 0) decisions.push("Sin altas nuevas de Rabbitter: revisar CTA de registro/descarga y fuentes de tráfico.");
    if (pendingBiz > 0) decisions.push(`Hay ${pendingBiz} solicitud(es) de negocio pendiente(s): resolver en Admin → Negocios.`);
    if (welcomeLeads + nicheLeads === 0) decisions.push("Sin leads de landing esta semana: revisar campañas/UTM y enlaces /wa.");
    if (waTemplates === 0) decisions.push("Sin envíos de plantilla WhatsApp esta semana: validar plantillas aprobadas y flujos de seguimiento.");
    if (orders7 === 0 && activeBiz > 0) decisions.push("Sin pedidos en 7 días con negocios activos: revisar operación/caja y compartir diagnóstico con el negocio.");
    const warnTotp = invariants.find((i) => i.metric === "admin_totp_missing" && i.status !== "ok");
    if (warnTotp) decisions.push(`Admin(s) sin TOTP: ${warnTotp.detail || "enrolar 2FA en Configuración → Seguridad"}.`);
    const warn2fa = invariants.find((i) => i.metric === "admin_2fa" && i.status !== "ok");
    if (warn2fa) decisions.push("Activar ADMIN_2FA_ENFORCE=1 en rabbitty-admin cuando los admins de tenant tengan TOTP.");

    return { lines, decisions };
  } catch (e) {
    console.warn("[ops-reports] métricas de producto fallaron:", e instanceof Error ? e.message : e);
    return { lines: [], decisions: [] };
  }
}

/** Construye el texto del informe (pura, para poder probarla sin Telegram). */
export function buildWeeklyReport(
  period: string,
  invariants: ReportInvariant[],
  business?: WeeklyBusinessReport,
): string {
  const byMetric = new Map(invariants.map((i) => [i.metric, i]));
  const lines: string[] = [`<b>Informe semanal de operación · ${period}</b>`];
  for (const group of GROUPS) {
    lines.push("", `<b>${group.title}</b>`);
    for (const metric of group.metrics) {
      const inv = byMetric.get(metric);
      if (inv) lines.push(line(inv));
    }
  }
  if (business && business.lines.length > 0) {
    lines.push("", "<b>PRODUCTO / NEGOCIO (últimos 7 días)</b>", ...business.lines);
  }
  if (business && business.decisions.length > 0) {
    lines.push("", "<b>DECISIONES SUGERIDAS</b>", ...business.decisions.map((d) => `· ${d}`));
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

    const business = await collectWeeklyBusiness(coreDb, invariants);
    const ok = await sendOpsTelegram(buildWeeklyReport(period, invariants, business));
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

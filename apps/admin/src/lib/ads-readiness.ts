/**
 * ── Gate de Ads pagados ──────────────────────────────────────────────────────
 *
 * La pauta se difiere hasta que la red tenga densidad real: afiliados activos,
 * Rabbititters activos y pedidos. Este módulo evalúa esos umbrales (sin
 * escribir nada) para que el informe semanal muestre el avance y para avisar
 * una sola vez (Telegram + correo) cuando el gate se cumple.
 *
 * Umbrales configurables en rabbitty-admin:
 *   ADS_GATE_MIN_AFFILIATES      (default 15)  negocios activos no sandbox
 *   ADS_GATE_MIN_ACTIVE_USERS    (default 250) Rabbititters activos 30 d no sandbox
 *   ADS_GATE_MIN_ORDERS_30D      (default 100) pedidos no test en 30 d
 */

import { sql } from "drizzle-orm";
import { sendOpsEmail } from "./ops-health";
import { sendOpsTelegram } from "./ops-telegram";

type Db = { execute: (q: any) => Promise<unknown> };

function rowsOf(res: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(res)) return res as Array<Record<string, unknown>>;
  const r = res as { rows?: Array<Record<string, unknown>> };
  return r?.rows ?? [];
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function envTarget(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export type AdsThresholds = {
  affiliates: number;
  activeUsers: number;
  orders30d: number;
};

export type AdsCriterion = {
  id: string;
  label: string;
  current: number;
  target: number;
  ok: boolean;
  unit: string;
};

export type AdsReadiness = {
  ready: boolean;
  criteria: AdsCriterion[];
  missing: string[];
  summary: string;
  checkedAt: string;
  error?: string;
};

export function adsThresholds(): AdsThresholds {
  return {
    affiliates: envTarget("ADS_GATE_MIN_AFFILIATES", 15),
    activeUsers: envTarget("ADS_GATE_MIN_ACTIVE_USERS", 250),
    orders30d: envTarget("ADS_GATE_MIN_ORDERS_30D", 100),
  };
}

/** Evalúa el gate con datos reales; fail-closed si la base no responde. */
export async function evaluateAdsReadiness(
  coreDb: Db,
  now: Date = new Date(),
): Promise<AdsReadiness> {
  const targets = adsThresholds();
  const checkedAt = now.toISOString();
  let activeAffiliates = 0;
  let activeUsers = 0;
  let orders30d = 0;
  let error: string | undefined;

  try {
    const core =
      rowsOf(
        await coreDb.execute(
          sql.raw(`select
            (select count(*)::int from "ownedBusinesses"
              where status in ('APPROVED','ACTIVE','VERIFIED')
                and coalesce(sandbox, false) = false) as active_affiliates,
            (select count(*)::int from "users"
              where coalesce(sandbox, false) = false
                and "lastActiveAt" >= now() - interval '30 days') as active_users
          `),
        ),
      )[0] ?? {};
    activeAffiliates = num(core.active_affiliates);
    activeUsers = num(core.active_users);
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 160) : "core db no disponible";
  }

  try {
    const { getRestaurantDb } = await import("@rabbitty/api/db");
    const restaurantDb = getRestaurantDb() as unknown as Db;
    const restaurant =
      rowsOf(
        await restaurantDb.execute(
          sql.raw(`select count(*)::int as orders_30d
            from orders
            where coalesce("isTest", false) = false
              and coalesce("billOnly", false) = false
              and status not in ('CANCELLED','CANCELED','REFUNDED')
              and "createdAt" >= now() - interval '30 days'
          `),
        ),
      )[0] ?? {};
    orders30d = num(restaurant.orders_30d);
  } catch (e) {
    error = error ?? (e instanceof Error ? e.message.slice(0, 160) : "restaurant db no disponible");
  }

  const criteria: AdsCriterion[] = [
    {
      id: "active_affiliates",
      label: "Afiliados activos",
      current: activeAffiliates,
      target: targets.affiliates,
      ok: activeAffiliates >= targets.affiliates,
      unit: "negocios",
    },
    {
      id: "active_rabbitters_30d",
      label: "Rabbititters activos (30 d)",
      current: activeUsers,
      target: targets.activeUsers,
      ok: activeUsers >= targets.activeUsers,
      unit: "usuarios",
    },
    {
      id: "orders_30d",
      label: "Pedidos últimos 30 d",
      current: orders30d,
      target: targets.orders30d,
      ok: orders30d >= targets.orders30d,
      unit: "pedidos",
    },
  ];

  const ready = !error && criteria.every((c) => c.ok);
  const missing = criteria
    .filter((c) => !c.ok)
    .map((c) => `${c.label}: faltan ${Math.max(0, c.target - c.current)} (${c.current}/${c.target})`);
  const summary = error
    ? `sin datos (${error})`
    : ready
      ? "LISTO para evaluar piloto de Ads pagados"
      : `EN ESPERA — ${missing.join(" · ")}`;

  return { ready, criteria, missing, summary, checkedAt, ...(error ? { error } : {}) };
}

/** Líneas para el informe semanal / Telegram. */
export function formatAdsReadiness(r: AdsReadiness): string[] {
  const detail = r.criteria
    .map((c) => `${c.label} ${c.current}/${c.target}`)
    .join(" · ");
  const lines = [`· Gate Ads pagados: ${r.ready ? "LISTO" : "EN ESPERA"} — ${detail}`];
  if (r.ready) {
    lines.push("· Siguiente paso: cargar IDs de GA4/Google Ads (o GTM) y activar piloto según Docs/OPS/ESTRATEGIA-ADS-Y-MEDICION.md");
  } else if (r.error) {
    lines.push(`· Gate Ads: sin datos completos (${r.error})`);
  }
  return lines;
}

/**
 * Avisa una sola vez cada 30 días cuando el gate pasa a LISTO. No escribe en
 * `auditEntries` si ningún canal pudo entregar el aviso (se reintenta luego).
 */
export async function notifyAdsReadinessIfDue(
  coreDb: Db,
  now: Date = new Date(),
): Promise<{
  ready: boolean;
  notified: boolean;
  telegramOk?: boolean;
  emailOk?: boolean;
  reason?: string;
  readiness: AdsReadiness;
}> {
  const readiness = await evaluateAdsReadiness(coreDb, now);
  if (!readiness.ready) return { ready: false, notified: false, readiness };

  const recent = rowsOf(
    await coreDb.execute(
      sql.raw(`select 1 from "auditEntries"
        where action = 'ADS_READINESS_MET'
          and "createdAt" > now() - interval '30 days'
        limit 1`),
    ),
  );
  if (recent.length > 0) {
    return { ready: true, notified: false, reason: "ya avisado en los últimos 30 días", readiness };
  }

  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const metricLines = readiness.criteria
    .map((c) => `· ${esc(c.label)}: ${c.current}/${c.target} ${esc(c.unit)}`)
    .join("\n");
  const text = [
    "<b>🚀 Rabbitty Ads · gate listo</b>",
    "La red ya cumple los umbrales mínimos para evaluar pauta pagada:",
    metricLines,
    "",
    "Decisión sugerida: revisar Docs/OPS/ESTRATEGIA-ADS-Y-MEDICION.md, cargar IDs de GA4/Google Ads (o GTM) en Vercel landing y activar un piloto controlado de Google Search (B2B /negocios + B2C /download).",
    "La pauta NO se activa sola; requiere tu autorización.",
  ].join("\n");

  const html = `<div style="font-family:system-ui,sans-serif">
    <h2 style="margin:0 0 4px">Rabbitty Ads · gate listo</h2>
    <p style="color:#555;margin:0 0 12px">${readiness.checkedAt}</p>
    <ul>${readiness.criteria.map((c) => `<li>${c.label}: <b>${c.current}/${c.target}</b> ${c.unit}</li>`).join("")}</ul>
    <p>La red ya cumple los umbrales mínimos para evaluar pauta pagada. Revisa <code>Docs/OPS/ESTRATEGIA-ADS-Y-MEDICION.md</code>, carga los IDs de medición en Vercel landing y decide el piloto. La pauta no se activa sola.</p>
  </div>`;

  const [telegramOk, emailOk] = await Promise.all([
    sendOpsTelegram(text),
    sendOpsEmail("🚀 Rabbitty Ads: gate listo para evaluar pauta", html),
  ]);
  if (!telegramOk && !emailOk) {
    return { ready: true, notified: false, telegramOk, emailOk, reason: "sin canal disponible", readiness };
  }

  try {
    await coreDb.execute(
      sql`insert into "auditEntries" ("action", "resource", "resourceId", "details")
          values ('ADS_READINESS_MET', 'ads-gate', 'ads-gate', ${JSON.stringify({
            criteria: readiness.criteria,
            channels: { telegram: telegramOk, email: emailOk },
          })})`,
    );
  } catch (e) {
    console.warn("[ads-readiness] no se pudo registrar el aviso:", e instanceof Error ? e.message : e);
  }

  return { ready: true, notified: true, telegramOk, emailOk, readiness };
}

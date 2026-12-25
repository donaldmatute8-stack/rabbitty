#!/usr/bin/env node
/**
 * Chequeo read-only para un vigía 24/7 (sin dependencias, sin servicios pagos).
 *
 * Uso:
 *   VIGIA_APP_URL=https://app.rabbitty.me \
 *   VIGIA_ADMIN_URL=https://admin.rabbitty.me \
 *   VIGIA_OPS_TOKEN=<OPS_READONLY_TOKEN> \
 *   node scripts/vigia-check.mjs
 *
 * Variables:
 *   VIGIA_APP_URL      URL de la app (default http://localhost:3100)
 *   VIGIA_ADMIN_URL    URL del admin (default http://localhost:3200)
 *   VIGIA_OPS_TOKEN    token read-only para /api/internal/ops-status (opcional;
 *                      si falta solo se revisan healthchecks públicos)
 *   VIGIA_TIMEOUT_MS   timeout por petición (default 15000)
 *
 * Salida: JSON por stdout; exit 0 si todo ok/warn, exit 1 si hay fallo o
 * invariante crítico. No imprime tokens ni datos de negocio.
 */
const appUrl = (process.env.VIGIA_APP_URL || 'http://localhost:3100').replace(/\/$/, '');
const adminUrl = (process.env.VIGIA_ADMIN_URL || 'http://localhost:3200').replace(/\/$/, '');
const opsToken = process.env.VIGIA_OPS_TOKEN || '';
const timeoutMs = Number(process.env.VIGIA_TIMEOUT_MS || 15000);

async function getJson(url, headers = {}) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, ms: Date.now() - t0, body };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t0, error: e instanceof Error ? e.message.slice(0, 160) : 'fetch error' };
  }
}

const report = { checkedAt: new Date().toISOString(), services: {}, ok: true, issues: [] };

const appHealth = await getJson(`${appUrl}/api/health`);
report.services.app = {
  ok: appHealth.ok && appHealth.status === 200,
  status: appHealth.status,
  ms: appHealth.ms,
  health: appHealth.body?.status || null,
  error: appHealth.error || null,
};
if (!report.services.app.ok) {
  report.ok = false;
  report.issues.push(`app health: ${appHealth.error || `HTTP ${appHealth.status}`}`);
}

const adminHealth = await getJson(`${adminUrl}/api/health?strict=1`);
const adminHealthy = adminHealth.ok && adminHealth.status === 200 && adminHealth.body?.status === 'ok';
report.services.admin = {
  ok: adminHealthy,
  status: adminHealth.status,
  ms: adminHealth.ms,
  health: adminHealth.body?.status || null,
  checks: adminHealth.body?.checks || null,
  error: adminHealth.error || null,
};
if (!adminHealthy) {
  report.ok = false;
  report.issues.push(`admin health: ${adminHealth.error || `HTTP ${adminHealth.status} (${adminHealth.body?.status || 'unknown'})`}`);
}

if (opsToken) {
  const ops = await getJson(`${adminUrl}/api/internal/ops-status`, { 'x-ops-token': opsToken });
  const body = ops.body || {};
  report.services.invariants = {
    ok: ops.ok && Boolean(body.ok) && body.status !== 'critical',
    status: ops.status,
    ms: ops.ms,
    global: body.status || null,
    counts: body.counts || null,
    critical: Array.isArray(body.invariants)
      ? body.invariants.filter((i) => i.status === 'critical').map((i) => ({ metric: i.metric, detail: i.detail }))
      : [],
    warn: Array.isArray(body.invariants)
      ? body.invariants.filter((i) => i.status === 'warn').map((i) => ({ metric: i.metric, detail: i.detail }))
      : [],
    error: ops.error || body.error || null,
  };
  if (!report.services.invariants.ok) {
    report.ok = false;
    report.issues.push(`invariantes: ${body.status || ops.error || `HTTP ${ops.status}`}`);
  }
} else {
  report.services.invariants = { ok: null, skipped: true, reason: 'VIGIA_OPS_TOKEN no definido' };
}

console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);

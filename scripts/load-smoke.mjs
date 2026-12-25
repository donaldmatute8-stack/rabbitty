#!/usr/bin/env node
/**
 * ── Load smoke (local/staging, sin herramientas pagas) ───────────────────────
 *
 * Uso:
 *   node scripts/load-smoke.mjs --concurrency 20 --duration 10 \
 *     --url http://localhost:3100/ \
 *     --url http://localhost:3100/api/health
 *
 * Opciones:
 *   --url <url>         repetible; también acepta lista separada por coma
 *   --concurrency <n>   default 20
 *   --duration <seg>    default 10
 *   --allow-remote      permite URLs no locales (NO usar contra producción)
 *
 * Por seguridad se niega a correr contra hosts remotos sin --allow-remote.
 * Solo hace GET; no modifica datos. Salida JSON por stdout; exit 1 si hay
 * errores HTTP/red.
 */
const args = process.argv.slice(2);
const urls = [];
let concurrency = 20;
let durationSec = 10;
let allowRemote = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--url') urls.push(args[++i]);
  else if (a.startsWith('--url=')) urls.push(a.slice(6));
  else if (a === '--concurrency') concurrency = Number(args[++i]);
  else if (a === '--duration') durationSec = Number(args[++i]);
  else if (a === '--allow-remote') allowRemote = true;
  else if (a === '--help' || a === '-h') {
    console.log('Uso: node scripts/load-smoke.mjs [--url URL]... [--concurrency N] [--duration S] [--allow-remote]');
    process.exit(0);
  }
}
if (urls.length === 1 && urls[0].includes(',')) urls.splice(0, 1, ...urls[0].split(',').map((s) => s.trim()).filter(Boolean));
if (urls.length === 0) urls.push('http://localhost:3100/', 'http://localhost:3100/api/health');
concurrency = Math.max(1, Math.min(200, Math.floor(Number(concurrency) || 20)));
durationSec = Math.max(1, Math.min(120, Number(durationSec) || 10));

const isLocal = (u) => {
  try {
    const h = new URL(u).hostname;
    return ['localhost', '127.0.0.1', '::1'].includes(h) || h.endsWith('.local');
  } catch { return false; }
};
for (const u of urls) {
  try { new URL(u); } catch { console.error(`URL inválida: ${u}`); process.exit(2); }
  if (!allowRemote && !isLocal(u)) {
    console.error(`Bloqueado por seguridad: ${u} no es local. Usa --allow-remote solo si sabes lo que haces (nunca producción).`);
    process.exit(2);
  }
}

const stats = { total: 0, ok: 0, errors: 0, statusCounts: {}, latencies: [], errorSamples: [] };
const deadline = Date.now() + durationSec * 1000;
const startedAt = new Date();

async function worker(id) {
  let i = id;
  while (Date.now() < deadline) {
    const url = urls[i % urls.length];
    i += concurrency;
    const t0 = performance.now();
    let status = 0;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      status = res.status;
      await res.arrayBuffer().catch(() => null);
    } catch (e) {
      status = 0;
      if (stats.errorSamples.length < 5) stats.errorSamples.push(e instanceof Error ? e.message.slice(0, 120) : 'fetch error');
    }
    const ms = performance.now() - t0;
    stats.total++;
    stats.latencies.push(ms);
    const key = String(status);
    stats.statusCounts[key] = (stats.statusCounts[key] || 0) + 1;
    if (status >= 200 && status < 400) stats.ok++;
    else stats.errors++;
  }
}

const wall0 = Date.now();
await Promise.all(Array.from({ length: concurrency }, (_, i) => worker(i)));
const wallMs = Date.now() - wall0;

const sorted = stats.latencies.slice().sort((a, b) => a - b);
const pct = (p) => sorted.length ? Number(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))].toFixed(1)) : 0;
const report = {
  ok: stats.errors === 0,
  urls,
  concurrency,
  durationSec: Number((wallMs / 1000).toFixed(2)),
  totalRequests: stats.total,
  okRequests: stats.ok,
  errors: stats.errors,
  rps: Number((stats.total / (wallMs / 1000)).toFixed(1)),
  statusCounts: stats.statusCounts,
  latencyMs: {
    avg: sorted.length ? Number((sorted.reduce((s, v) => s + v, 0) / sorted.length).toFixed(1)) : 0,
    p50: pct(50),
    p95: pct(95),
    p99: pct(99),
    max: sorted.length ? Number(sorted[sorted.length - 1].toFixed(1)) : 0,
  },
  errorSamples: stats.errorSamples,
  startedAt: startedAt.toISOString(),
};
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);

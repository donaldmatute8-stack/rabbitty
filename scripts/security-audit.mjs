#!/usr/bin/env node
/**
 * ── Auditoría de seguridad local (sin herramientas pagas) ───────────────────
 *
 * Uso:
 *   node scripts/security-audit.mjs [--no-deps]
 *
 * Revisa:
 *  1. Archivos sensibles versionados (`.env`, `.p8`, `.pem`, `.key`, etc.).
 *  2. Patrones de secretos de alta confianza en archivos tracked (reporta
 *     solo ruta + tipo, jamás el valor).
 *  3. Dependencias con `pnpm audit --json` (si hay red; `--no-deps` lo omite).
 *
 * Salida JSON; exit 1 si encuentra secretos versionados o vulnerabilidades
 * critical/high. No modifica nada.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const noDeps = process.argv.includes('--no-deps');
const root = process.cwd();
const report = {
  ok: true,
  generatedAt: new Date().toISOString(),
  trackedSensitiveFiles: [],
  secretHits: [],
  dependencyAudit: null,
  notes: [],
};

const sensitiveFileRe = /(^|\/)(\.env($|\.)|.*\.(p8|pem|key|p12|mobileprovision|dump|bak)$|id_rsa|id_ed25519)$/i;
const allowedFileRe = /(^|\/)(\.env\.example|\.env\.sample|\.env\.template)$/i;

const ls = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
if (ls.status !== 0) {
  report.ok = false;
  report.notes.push('No se pudo ejecutar git ls-files');
  console.log(JSON.stringify(report, null, 2));
  process.exit(1);
}
const files = String(ls.stdout || '').split('\0').filter(Boolean);

const secretPatterns = [
  { name: 'private-key-block', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { name: 'stripe-live-secret', re: /\bsk_live_[A-Za-z0-9]{12,}\b/ },
  { name: 'stripe-webhook-secret', re: /\bwhsec_[A-Za-z0-9]{16,}\b/ },
  { name: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/ },
  { name: 'aws-access-key-id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
];
const skipExtRe = /\.(png|jpe?g|gif|webp|ico|pdf|zip|mp4|mov|woff2?|ttf|lock|snap)$/i;
const skipNameRe = /^(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/;

for (const rel of files) {
  if (allowedFileRe.test(rel)) continue;
  if (sensitiveFileRe.test(rel) && !rel.startsWith('.github/workflows/')) {
    // workflow files con "backup" en el nombre son legítimos; se excluyen arriba
    report.trackedSensitiveFiles.push(rel);
  }
  if (skipExtRe.test(rel) || skipNameRe.test(path.basename(rel))) continue;
  let text;
  try {
    const full = path.join(root, rel);
    const st = fs.statSync(full);
    if (!st.isFile() || st.size > 2 * 1024 * 1024) continue;
    text = fs.readFileSync(full, 'utf8');
  } catch { continue; }
  for (const p of secretPatterns) {
    if (p.re.test(text)) report.secretHits.push({ file: rel, pattern: p.name });
  }
}
// workflows de backup no son secretos
report.trackedSensitiveFiles = report.trackedSensitiveFiles.filter((f) => !/db-backup-cron/i.test(f));

if (!noDeps) {
  try {
    const audit = spawnSync('pnpm', ['audit', '--json', '--audit-level=high'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 120000,
      maxBuffer: 16 * 1024 * 1024,
    });
    if (!audit.stdout || !audit.stdout.trim()) {
      report.dependencyAudit = { skipped: true, reason: 'pnpm audit sin salida JSON' };
    } else {
      let json = null;
      try { json = JSON.parse(audit.stdout); } catch {
        report.dependencyAudit = { skipped: true, reason: 'respuesta no-JSON de pnpm audit' };
      }
      if (json) {
        const meta = json.metadata?.vulnerabilities || {};
        const advisories = json.advisories || {};
        const highCritical = Object.values(advisories)
          .filter((a) => a && (a.severity === 'high' || a.severity === 'critical'))
          .map((a) => ({ module: a.module_name, severity: a.severity, title: String(a.title || '').slice(0, 120) }));
        report.dependencyAudit = {
          skipped: false,
          exitCode: audit.status,
          vulnerabilities: meta,
          highCritical: highCritical.slice(0, 20),
          highCriticalCount: highCritical.length,
        };
      }
    }
  } catch (e) {
    report.dependencyAudit = { skipped: true, reason: e instanceof Error ? e.message.slice(0, 120) : 'error' };
  }
}

if (report.trackedSensitiveFiles.length > 0 || report.secretHits.length > 0) report.ok = false;
const depHigh = report.dependencyAudit?.highCriticalCount || 0;
const depCrit = Number(report.dependencyAudit?.vulnerabilities?.critical || 0);
if (depHigh > 0 || depCrit > 0) report.ok = false;

console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);

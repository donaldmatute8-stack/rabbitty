#!/usr/bin/env node
/**
 * ── Restore drill (local, sin servicios pagos) ───────────────────────────────
 *
 * Prueba el procedimiento real de respaldo/restore sin tocar producción:
 *   1. Toma un dump lógico (`pg_dump -Fc`) de una fuente de staging o usa un
 *      dump existente (`RESTORE_DUMP_FILE`, p. ej. bajado de S3).
 *   2. Crea una base SCRATCH en Postgres local (localhost/127.0.0.1).
 *   3. Restaura con `pg_restore --no-owner --no-privileges`.
 *   4. Verifica tablas clave y compara conteos contra la fuente (si es live).
 *   5. Borra la base scratch (salvo RESTORE_KEEP_DB=1).
 *
 * Uso:
 *   RESTORE_SOURCE_URL=<url staging> node scripts/restore-drill.mjs
 *   RESTORE_DUMP_FILE=/ruta/backup.dump node scripts/restore-drill.mjs
 *
 * Variables:
 *   RESTORE_LOCAL_ADMIN_URL  default postgresql://localhost:5432/postgres
 *                            (host debe ser local; el script se niega si no)
 *   RESTORE_KEEP_DB=1        conserva la base scratch para inspección
 *   PG_BIN                   carpeta de binarios de Postgres
 *                            (default /opt/homebrew/opt/postgresql@18/bin si existe)
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PG_CANDIDATE = '/opt/homebrew/opt/postgresql@18/bin';
const PG_BIN = process.env.PG_BIN || (fs.existsSync(path.join(PG_CANDIDATE, 'pg_dump')) ? PG_CANDIDATE : '');
const bin = (name) => (PG_BIN ? path.join(PG_BIN, name) : name);

const sourceUrl = process.env.RESTORE_SOURCE_URL || '';
const dumpFileIn = process.env.RESTORE_DUMP_FILE || '';
const keepDb = process.env.RESTORE_KEEP_DB === '1';
const localAdminUrl = process.env.RESTORE_LOCAL_ADMIN_URL || 'postgresql://localhost:5432/postgres';

function assertLocal(url) {
  let u;
  try { u = new URL(url); } catch { throw new Error('RESTORE_LOCAL_ADMIN_URL inválida'); }
  const host = u.hostname;
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error(`El destino del drill debe ser local (recibido: ${host}). No se restaura sobre Neon/remoto.`);
  }
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: opts.encoding ?? 'utf8', maxBuffer: 16 * 1024 * 1024, ...opts });
  if (r.error) throw new Error(`${path.basename(cmd)}: ${r.error.message}`);
  if (r.status !== 0) {
    const err = String(opts.binary ? '' : (r.stderr || '')).trim().slice(0, 400);
    throw new Error(`${path.basename(cmd)} salió ${r.status}${err ? `: ${err}` : ''}`);
  }
  return r;
}
function runBuffer(cmd, args, env) {
  const r = spawnSync(cmd, args, { maxBuffer: 256 * 1024 * 1024, env: { ...process.env, ...env } });
  if (r.error) throw new Error(`${path.basename(cmd)}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} salió ${r.status}: ${String(r.stderr || '').slice(0, 300)}`);
  return r.stdout;
}
function psql(url, sql) {
  const r = run(bin('psql'), [url, '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql]);
  return String(r.stdout || '').trim();
}
function dbUrlFor(adminUrl, dbName) {
  const u = new URL(adminUrl);
  u.pathname = `/${dbName}`;
  return u.toString();
}

const result = { ok: false, startedAt: new Date().toISOString() };
let scratchDb = null;
let scratchUrl = null;
let dumpBuffer = null;
let dumpTempPath = null;
let scratchCreated = false;
let localCreated = false;

try {
  assertLocal(localAdminUrl);
  if (!sourceUrl && !dumpFileIn) {
    throw new Error('Define RESTORE_SOURCE_URL (staging) o RESTORE_DUMP_FILE (dump local/S3)');
  }
  run(bin('pg_dump'), ['--version']);
  run(bin('pg_restore'), ['--version']);
  run(bin('psql'), [localAdminUrl, '-X', '-At', '-c', 'select 1']);

  const tDump = Date.now();
  if (dumpFileIn) {
    dumpBuffer = fs.readFileSync(dumpFileIn);
    result.dumpSource = `file:${path.basename(dumpFileIn)}`;
  } else {
    dumpBuffer = runBuffer(bin('pg_dump'), [
      '-Fc', '--no-owner', '--no-privileges', '--schema=public', sourceUrl,
    ], { PGSSLMODE: sourceUrl.includes('localhost') || sourceUrl.includes('127.0.0.1') ? 'disable' : 'require' });
    result.dumpSource = 'live';
  }
  result.dumpMs = Date.now() - tDump;
  result.dumpBytes = dumpBuffer.length;
  if (dumpBuffer.length < 5 * 1024 || dumpBuffer.subarray(0, 5).toString('latin1') !== 'PGDMP') {
    throw new Error('El dump no parece válido (cabecera PGDMP o tamaño insuficiente)');
  }
  dumpTempPath = path.join(os.tmpdir(), `rabbitty-restore-drill-${Date.now()}.dump`);
  fs.writeFileSync(dumpTempPath, dumpBuffer);

  scratchDb = `rabbitty_restore_drill_${Date.now()}`;
  psql(localAdminUrl, `CREATE DATABASE "${scratchDb}"`);
  scratchCreated = true;
  scratchUrl = dbUrlFor(localAdminUrl, scratchDb);

  const tRestore = Date.now();
  const restore = spawnSync(bin('pg_restore'), [
    '--no-owner', '--no-privileges', '--dbname', scratchUrl, dumpTempPath,
  ], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  result.restoreMs = Date.now() - tRestore;
  result.restoreExit = restore.status;
  // pg_restore puede devolver warnings por extensiones/ACL; solo fallamos si no creó tablas.
  if (restore.error) throw new Error(`pg_restore: ${restore.error.message}`);

  result.tables = Number(psql(scratchUrl, `select count(*) from information_schema.tables where table_schema='public'`));
  if (!result.tables || result.tables < 20) {
    throw new Error(`restore incompleto: solo ${result.tables} tablas (stderr: ${String(restore.stderr || '').slice(0, 200)})`);
  }
  result.restoreWarnings = String(restore.stderr || '').split('\n').filter((l) => l.includes('error:')).length;

  const keyTables = ['users', 'ownedBusinesses', 'restaurants', 'branches', 'menu_items', 'orders', 'order_items'];
  result.counts = {};
  for (const t of keyTables) {
    try {
      result.counts[t] = Number(psql(scratchUrl, `select count(*) from "${t}"`));
    } catch {
      result.counts[t] = null;
    }
  }
  if (!dumpFileIn) {
    result.sourceCounts = {};
    result.mismatches = [];
    for (const t of keyTables) {
      try {
        result.sourceCounts[t] = Number(psql(sourceUrl, `select count(*) from "${t}"`));
      } catch {
        result.sourceCounts[t] = null;
      }
      if (result.sourceCounts[t] !== result.counts[t]) {
        result.mismatches.push(`${t}: source=${result.sourceCounts[t]} restore=${result.counts[t]}`);
      }
    }
    if (result.mismatches.length > 0) throw new Error(`conteos no coinciden: ${result.mismatches.join(', ')}`);
  }
  result.ok = true;
  result.finishedAt = new Date().toISOString();
} catch (e) {
  result.error = e instanceof Error ? e.message : String(e);
  result.finishedAt = new Date().toISOString();
} finally {
  if (scratchCreated && scratchDb && !keepDb) {
    try { psql(localAdminUrl, `DROP DATABASE IF EXISTS "${scratchDb}" WITH (FORCE)`); result.dropped = true; } catch { result.dropped = false; }
  } else if (scratchCreated && keepDb) {
    result.dropped = false;
    result.database = scratchDb;
  }
  if (dumpTempPath) { try { fs.unlinkSync(dumpTempPath); } catch {} }
}
console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);

/**
 * ── Foto de ciclo Bunz (D2.1) ───────────────────────────────────────────────
 *
 * Calcula los totales desde el LIBRO y guarda la foto con huella. Idempotente:
 * recalcular el mismo ciclo la reemplaza.
 *
 * Uso:
 *   node --import tsx Docs/OPS/herramientas/snapshot-bunz-cycle.ts \
 *     --business <id> --from 2026-11-01 --to 2026-12-01
 */

import fs from "node:fs";
import path from "node:path";

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

function loadNeon(): string {
  if (process.env.CORE_DATABASE_URL) return process.env.CORE_DATABASE_URL;
  const raw = fs.readFileSync(path.join(process.cwd(), ".env"), "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*CORE_DATABASE_URL\s*=\s*(.+)$/);
    if (m && m[1].includes("neon.tech")) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("No hay CORE_DATABASE_URL de Neon");
}

async function main() {
  const businessId = arg("business");
  const from = arg("from");
  const to = arg("to");
  if (!businessId || !from || !to) throw new Error("Faltan --business, --from o --to");

  const url = loadNeon();
  process.env.CORE_DATABASE_URL = url;
  process.env.RESTAURANT_DATABASE_URL = url;

  const { getRestaurantDb } = await import("../../../packages/api/src/db");
  const { saveCycleSnapshot } = await import("../../../packages/api/src/services/bunzCycles");

  const result = await saveCycleSnapshot(getRestaurantDb(), {
    businessId,
    periodStart: new Date(`${from}T00:00:00.000Z`),
    periodEnd: new Date(`${to}T00:00:00.000Z`),
  });

  console.log(
    JSON.stringify({
      businessId,
      from,
      to,
      opening: result.opening,
      emitted: result.totals.emitted,
      redeemed: result.totals.redeemed,
      closing: result.closing,
      movements: result.totals.movements,
      reversals: result.totals.reversals,
      hash: result.hash,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

/**
 * ── Auditoría del libro de Bunz (solo lectura) ──────────────────────────────
 *
 * Compara lo que dice la venta (`orders.bunzReward/bunzPaid`) con lo que dice el
 * libro (`bunz_ledger_entries`). No escribe nada.
 *
 * Uso:
 *   node --import tsx Docs/OPS/herramientas/audit-bunz-ledger.ts \
 *     --business <id> [--from 2026-10-01] [--to 2026-12-10]
 */

import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

function dbUrl(): string {
  if (process.env.CORE_DATABASE_URL) return process.env.CORE_DATABASE_URL;
  const envPath = path.join(process.cwd(), ".env");
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*CORE_DATABASE_URL\s*=\s*(.+)$/);
    if (m && m[1].includes("neon.tech")) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("No hay CORE_DATABASE_URL de Neon");
}

async function main() {
  const businessId = arg("business");
  if (!businessId) throw new Error("Falta --business");
  const from = arg("from") ?? "2026-01-01";
  const to = arg("to") ?? new Date().toISOString().slice(0, 10);

  const sql = postgres(dbUrl(), { max: 1, ssl: "require" });
  try {
    const orders = await sql<any[]>`
      select o.id, o."createdAt"::text at, o.status, o."bunzReward", o."bunzPaid"
      from orders o
      join branches b on b.id = o."branchId"
      join restaurants r on r.id = b."restaurantId"
      where r."businessId" = ${businessId}
        and o."createdAt" >= ${from}::date
        and o."createdAt" < (${to}::date + interval '1 day')
        and (o."bunzReward" > 0 or o."bunzPaid" > 0)
      order by o."createdAt"
    `;

    const orderIds = orders.map((o) => o.id);
    const ledger = orderIds.length
      ? await sql<any[]>`
          select id, "groupId", account, "refType", "refId", direction, amount, "businessId", ts
          from bunz_ledger_entries
          where ( "businessId" = ${businessId}
                  or ("businessId" is null and "refId" in ${sql(orderIds)}) )
            and ts >= ${from}::date
            and ts < (${to}::date + interval '1 day')
        `
      : [];

    const byOrder = new Map<string, any[]>();
    for (const e of ledger) {
      const key = String(e.refId ?? "");
      const list = byOrder.get(key) ?? [];
      list.push(e);
      byOrder.set(key, list);
    }

    let ok = 0;
    const problems: string[] = [];

    for (const o of orders) {
      const entries = byOrder.get(o.id) ?? [];
      const rewardDebit = entries
        .filter((e) => e.refType === "reward" && e.direction === "debit")
        .reduce((a, e) => a + Number(e.amount), 0);
      const redemption = entries
        .filter((e) => e.refType === "redemption" && e.direction === "debit")
        .reduce((a, e) => a + Number(e.amount), 0);

      const needReward = Number(o.bunzReward) || 0;
      const needRedemption = Number(o.bunzPaid) || 0;

      const issues: string[] = [];
      if (needReward > 0 && rewardDebit !== needReward) {
        issues.push(`emisión orden=${needReward} libro=${rewardDebit}`);
      }
      if (needRedemption > 0 && redemption !== needRedemption) {
        issues.push(`redención orden=${needRedemption} libro=${redemption}`);
      }
      if (issues.length === 0) ok += 1;
      else {
        problems.push(
          `${o.id} ${o.status} ${o.at} · ${issues.join(" · ")}`,
        );
      }
    }

    const known = new Set(orders.map((o) => o.id));
    const orphans = ledger.filter((e) => e.refId && !known.has(String(e.refId)));

    console.log(`órdenes con Bunz: ${orders.length}`);
    console.log(`cuadran: ${ok}`);
    console.log(`con diferencia: ${problems.length}`);
    for (const p of problems) console.log("  - " + p);
    console.log(`asientos huérfanos (sin orden en el rango): ${orphans.length}`);
    for (const o of orphans.slice(0, 10)) {
      console.log(`  - ${o.id} ${o.refType} ${o.direction} ${o.amount} ref=${o.refId}`);
    }
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

/**
 * ── Backfill del libro de Bunz (seco por defecto) ───────────────────────────
 *
 * Regla de oro: solo asienta órdenes que tengan una `transactions` que cuadre
 * (mismo monto, mismo fiat y fecha cercana). Es la definición operativa de
 * "venta real" que fijó el fundador: 153 Bunz, no 221.
 *
 * Uso:
 *   node --import tsx Docs/OPS/herramientas/backfill-bunz-ledger.ts \
 *     --business <id> [--from 2026-10-01] [--to 2026-12-10] [--apply]
 *
 * Sin `--apply` no escribe: imprime lo que haría.
 */

import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import {
  buildEmissionLedger,
  buildRedemptionLedger,
} from "../../../packages/api/src/services/bunzBooks";

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

function dbUrl(): string {
  if (process.env.CORE_DATABASE_URL) return process.env.CORE_DATABASE_URL;
  const raw = fs.readFileSync(path.join(process.cwd(), ".env"), "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*CORE_DATABASE_URL\s*=\s*(.+)$/);
    if (m && m[1].includes("neon.tech")) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("No hay CORE_DATABASE_URL de Neon");
}

const DAY = 24 * 60 * 60 * 1000;

async function main() {
  const businessId = arg("business");
  if (!businessId) throw new Error("Falta --business");
  const from = arg("from") ?? "2026-01-01";
  const to = arg("to") ?? new Date().toISOString().slice(0, 10);
  const apply = process.argv.includes("--apply");

  const sql = postgres(dbUrl(), { max: 1, ssl: "require" });
  try {
    const orders = await sql<any[]>`
      select o.id, o."branchId", o."createdAt", o.status, o.total, o."bunzReward", o."bunzPaid"
      from orders o
      join branches b on b.id = o."branchId"
      join restaurants r on r.id = b."restaurantId"
      where r."businessId" = ${businessId}
        and o."createdAt" >= ${from}::date
        and o."createdAt" < (${to}::date + interval '1 day')
        and (o."bunzReward" > 0 or o."bunzPaid" > 0)
      order by o."createdAt"
    `;

    const tx = await sql<any[]>`
      select id, "bunzMinted", "fiatAmount", "createdAt", status
      from transactions
      where "businessId" = ${businessId} and status = 'MINTED'
    `;

    const orderIds = orders.map((o) => o.id);
    const existing = orderIds.length
      ? await sql<any[]>`
          select "refId", "refType", direction, amount
          from bunz_ledger_entries
          where "refId" in ${sql(orderIds)}
        `
      : [];
    const booked = new Set(
      existing.filter((e) => e.direction === "debit").map((e) => `${e.refId}:${e.refType}`),
    );

    const eligible: Array<{ order: any; txId: string; bunz: number }> = [];
    const skipped: Array<{ order: any; reason: string }> = [];

    for (const o of orders) {
      if (o.status === "VOID" || o.status === "VOIDED" || o.status === "CANCELLED") {
        skipped.push({ order: o, reason: "anulada" });
        continue;
      }
      if (booked.has(`${o.id}:reward`) && booked.has(`${o.id}:redemption`)) {
        skipped.push({ order: o, reason: "ya asentada" });
        continue;
      }
      const match = tx.find(
        (t) =>
          Number(t.bunzMinted) === Number(o.bunzReward) &&
          Math.abs(Number(t.fiatAmount) - Number(o.total)) < 0.01 &&
          Math.abs(new Date(t.createdAt).getTime() - new Date(o.createdAt).getTime()) <= 2 * DAY,
      );
      if (!match) {
        skipped.push({ order: o, reason: "sin transacción que cuadre (prueba/legado)" });
        continue;
      }
      eligible.push({ order: o, txId: match.id, bunz: Number(o.bunzReward) });
    }

    const total = eligible.reduce((a, e) => a + e.bunz, 0);
    console.log(`modo: ${apply ? "APLICAR" : "SECO"}`);
    console.log(`órdenes con Bunz: ${orders.length}`);
    console.log(`elegibles (cuadran con transactions): ${eligible.length} · ${total} Bunz`);
    for (const e of eligible) {
      console.log(`  + ${e.order.id} ${e.order.status} ${e.order["createdAt"].toISOString()} → ${e.bunz} Bunz (tx ${e.txId})`);
    }
    console.log(`omitidas: ${skipped.length}`);
    for (const s of skipped) {
      console.log(`  - ${s.order.id} ${s.order.status} → ${s.reason}`);
    }

    if (!apply) {
      console.log("Nada escrito. Repite con --apply cuando el cuadre esté aprobado.");
      return;
    }

    // Atribución: asientos históricos sin negocio cuyo `refId` es una orden suya.
    const attributed = await sql`
      update bunz_ledger_entries l
      set "businessId" = ${businessId}, "branchId" = o."branchId"
      from orders o
      join branches b on b.id = o."branchId"
      join restaurants r on r.id = b."restaurantId"
      where l."refId" = o.id
        and l."businessId" is null
        and r."businessId" = ${businessId}
      returning l.id
    `;
    console.log(`asientos atribuidos al negocio: ${attributed.length}`);


    let written = 0;
    for (const e of eligible) {
      const o = e.order;
      if (Number(o.bunzReward) > 0) {
        const rows = buildEmissionLedger({
          orderId: o.id,
          bunz: Number(o.bunzReward),
          at: new Date(o.createdAt),
          businessId,
          branchId: o.branchId,
          cycleId: "backfill-2026-12",
        });
        const inserted = await sql`
          insert into bunz_ledger_entries ${sql(rows)}
          on conflict (id) do nothing
          returning id
        `;
        written += inserted.length;
      }
      if (Number(o.bunzPaid) > 0) {
        const rows = buildRedemptionLedger({
          orderId: o.id,
          bunz: Number(o.bunzPaid),
          at: new Date(o.createdAt),
          businessId,
          branchId: o.branchId,
          cycleId: "backfill-2026-12",
        });
        const inserted = await sql`
          insert into bunz_ledger_entries ${sql(rows)}
          on conflict (id) do nothing
          returning id
        `;
        written += inserted.length;
      }
    }
    console.log(`asientos escritos: ${written}`);
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

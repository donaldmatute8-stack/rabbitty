/**
 * ── Export de movimientos Bunz por negocio (solo lectura) ───────────────────
 *
 * Para D2 de la matriz de decisiones: necesita movimientos verificables
 * (emisión, redención, reverso, ajuste), no saldos.
 *
 * Uso:
 *   node --import tsx Docs/OPS/herramientas/export-bunz.ts \
 *     --business <id> [--branch <id>] [--from 2026-10-01] [--to 2026-12-10] \
 *     [--out /tmp/626.csv]
 *
 * No escribe en la base. No imprime datos personales: solo ids de orden y montos.
 *
 * Lo que NO puede entregar hoy:
 *   · saldo antes/después por movimiento (no se persiste),
 *   · asientos de ledger de un negocio cuando `refId` no es una orden suya
 *     (la tabla no guarda el negocio),
 *   · reversos históricos (no hay tabla de historial de estado por orden).
 */

import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

type Row = {
  fecha: string;
  tipo: "emision" | "redencion" | "ledger" | "capacidad" | "transaccion";
  referencia: string;
  monto: number;
  direccion: "debito" | "credito" | "—";
  origen: string;
  estado: string;
  canal: string;
  sucursal: string;
};

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

function dbUrl(): string {
  if (process.env.CORE_DATABASE_URL) return process.env.CORE_DATABASE_URL;
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) throw new Error("Falta CORE_DATABASE_URL o .env");
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*CORE_DATABASE_URL\s*=\s*(.+)$/);
    if (m && m[1].includes("neon.tech")) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("No hay CORE_DATABASE_URL de Neon en .env");
}

function csv(rows: Row[]): string {
  const head = "fecha,tipo,referencia,monto,direccion,origen,estado,canal,sucursal";
  const body = rows.map((r) =>
    [
      r.fecha,
      r.tipo,
      r.referencia,
      r.monto,
      r.direccion,
      r.origen,
      r.estado,
      r.canal,
      r.sucursal,
    ]
      .map((v) => `"${String(v).replace(/"/g, '""')}"`)
      .join(","),
  );
  return [head, ...body].join("\n") + "\n";
}

async function main() {
  const businessId = arg("business");
  if (!businessId) throw new Error("Falta --business");
  const branchId = arg("branch");
  const from = arg("from") ?? "2026-01-01";
  const to = arg("to") ?? new Date().toISOString().slice(0, 10);
  const out = arg("out");

  const sql = postgres(dbUrl(), { max: 1, ssl: "require" });
  try {
    const branches = await sql<{ id: string; name: string }[]>`
      select b.id, b.name
      from branches b
      join restaurants r on r.id = b."restaurantId"
      where r."businessId" = ${businessId}
    `;
    const branchIds = (branchId ? branches.filter((b) => b.id === branchId) : branches).map(
      (b) => b.id,
    );
    if (branchIds.length === 0) throw new Error("El negocio no tiene sucursales para el filtro");

    const branchName = new Map(branches.map((b) => [b.id, b.name]));

    const rows: Row[] = [];

    const orders = await sql<any[]>`
      select id, "branchId", "createdAt", status, channel, "bunzReward", "bunzPaid"
      from orders
      where "branchId" = any(${branchIds})
        and "createdAt" >= ${from}::date
        and "createdAt" < (${to}::date + interval '1 day')
        and ("bunzReward" > 0 or "bunzPaid" > 0)
      order by "createdAt"
    `;

    for (const o of orders) {
      if (Number(o.bunzReward) > 0) {
        rows.push({
          fecha: new Date(o.createdAt).toISOString(),
          tipo: "emision",
          referencia: o.id,
          monto: Number(o.bunzReward),
          direccion: "credito",
          origen: "order.bunzReward",
          estado: String(o.status),
          canal: String(o.channel ?? "—"),
          sucursal: branchName.get(o.branchId) ?? o.branchId,
        });
      }
      if (Number(o.bunzPaid) > 0) {
        rows.push({
          fecha: new Date(o.createdAt).toISOString(),
          tipo: "redencion",
          referencia: o.id,
          monto: Number(o.bunzPaid),
          direccion: "debito",
          origen: "order.bunzPaid",
          estado: String(o.status),
          canal: String(o.channel ?? "—"),
          sucursal: branchName.get(o.branchId) ?? o.branchId,
        });
      }
    }

    const ledger = await sql<any[]>`
      select l.id, l.ts, l.account, l.direction, l.amount, l."refType", l."refId", l.sandbox
      from bunz_ledger_entries l
      join orders o on o.id = l."refId"
      where o."branchId" = any(${branchIds})
        and l.ts >= ${from}::date
        and l.ts < (${to}::date + interval '1 day')
      order by l.ts
    `;
    for (const l of ledger) {
      rows.push({
        fecha: new Date(l.ts).toISOString(),
        tipo: "ledger",
        referencia: String(l.refId ?? l.id),
        monto: Number(l.amount),
        direccion: l.direction === "debit" ? "debito" : "credito",
        origen: `${l.account}:${l.refType}${l.sandbox ? ":sandbox" : ""}`,
        estado: "registrado",
        canal: "—",
        sucursal: "—",
      });
    }

    const capacity = await sql<any[]>`
      select id, type, actor, amount, "createdAt"
      from merchant_capacity_events
      where "affiliateId" = ${businessId}
        and "createdAt" >= ${from}::date
        and "createdAt" < (${to}::date + interval '1 day')
      order by "createdAt"
    `;
    for (const c of capacity) {
      rows.push({
        fecha: new Date(c.createdAt).toISOString(),
        tipo: "capacidad",
        referencia: String(c.id),
        monto: Number(c.amount),
        direccion: "—",
        origen: `${c.type}:${c.actor}`,
        estado: "registrado",
        canal: "—",
        sucursal: "—",
      });
    }

    const tx = await sql<any[]>`
      select id, "bunzMinted", status, "createdAt"
      from transactions
      where "businessId" = ${businessId}
        and "createdAt" >= ${from}::date
        and "createdAt" < (${to}::date + interval '1 day')
      order by "createdAt"
    `;
    for (const t of tx) {
      rows.push({
        fecha: new Date(t.createdAt).toISOString(),
        tipo: "transaccion",
        referencia: String(t.id),
        monto: Number(t.bunzMinted),
        direccion: "credito",
        origen: "transactions.bunzMinted",
        estado: String(t.status),
        canal: "—",
        sucursal: "—",
      });
    }

    rows.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));

    const output = csv(rows);
    if (out) {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, output);
      console.log(`filas=${rows.length} archivo=${out}`);
    } else {
      process.stdout.write(output);
    }

    const totals = rows.reduce<Record<string, number>>((acc, r) => {
      acc[`${r.tipo}:${r.direccion}`] = (acc[`${r.tipo}:${r.direccion}`] ?? 0) + r.monto;
      return acc;
    }, {});
    console.error("totales:", JSON.stringify(totals));
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

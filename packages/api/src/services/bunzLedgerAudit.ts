import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { bunzLedgerEntries, orders } from "@rabbitty/database-restaurant/schema";

/**
 * ── D2.1 · Auditoría órdenes ↔ libro ────────────────────────────────────────
 *
 * Compara lo que dice la venta (`orders.bunzReward/bunzPaid`) con los débitos del
 * libro. Solo lee: no corrige ni pausa.
 *
 * Se usa en la conciliación RP-2B (admin) y en el mantenimiento diario, para que
 * una orden con Bunz sin asiento no pase desapercibida.
 */

export type LedgerGap = {
  orderId: string;
  status: string;
  createdAt: string;
  reward: number;
  paid: number;
  ledgerReward: number;
  ledgerRedemption: number;
};

export type LedgerAuditResult = {
  checked: number;
  gaps: LedgerGap[];
  windowDays: number;
  since: string;
};

const round2 = (v: number) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;

export async function auditOrdersVsLedger(
  db: any,
  { windowDays = 7, now = new Date(), limit = 500 }: { windowDays?: number; now?: Date; limit?: number } = {},
): Promise<LedgerAuditResult> {
  const since = new Date(now.getTime() - windowDays * 86_400_000);

  const rows = await db
    .select({
      id: orders.id,
      status: orders.status,
      createdAt: orders.createdAt,
      reward: orders.bunzReward,
      paid: orders.bunzPaid,
    })
    .from(orders)
    .where(
      and(
        gte(orders.createdAt, since),
        sql`(${orders.bunzReward} > 0 OR ${orders.bunzPaid} > 0)`,
      ),
    )
    .limit(limit);

  if (rows.length === 0) {
    return { checked: 0, gaps: [], windowDays, since: since.toISOString() };
  }

  const ids = rows.map((o: any) => o.id);
  const debits = await db
    .select({
      refId: bunzLedgerEntries.refId,
      refType: bunzLedgerEntries.refType,
      amount: bunzLedgerEntries.amount,
    })
    .from(bunzLedgerEntries)
    .where(
      and(
        inArray(bunzLedgerEntries.refId, ids),
        inArray(bunzLedgerEntries.refType, ["reward", "redemption"]),
        eq(bunzLedgerEntries.direction, "debit"),
      ),
    );

  const sums = new Map<string, { reward: number; redemption: number }>();
  for (const d of debits as any[]) {
    const key = String(d.refId);
    const acc = sums.get(key) ?? { reward: 0, redemption: 0 };
    if (d.refType === "reward") acc.reward += Number(d.amount);
    else acc.redemption += Number(d.amount);
    sums.set(key, acc);
  }

  const gaps: LedgerGap[] = [];
  for (const o of rows as any[]) {
    const got = sums.get(o.id) ?? { reward: 0, redemption: 0 };
    const reward = Number(o.reward) || 0;
    const paid = Number(o.paid) || 0;
    const badReward = reward > 0 && Math.abs(round2(got.reward) - reward) > 0.01;
    const badRedemption = paid > 0 && Math.abs(round2(got.redemption) - paid) > 0.01;
    if (!badReward && !badRedemption) continue;
    gaps.push({
      orderId: o.id,
      status: String(o.status),
      createdAt: new Date(o.createdAt).toISOString(),
      reward,
      paid,
      ledgerReward: round2(got.reward),
      ledgerRedemption: round2(got.redemption),
    });
  }

  return { checked: rows.length, gaps, windowDays, since: since.toISOString() };
}

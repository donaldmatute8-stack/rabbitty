import crypto from "node:crypto";
import { and, desc, eq, gte, lt, lte, sql } from "drizzle-orm";
import {
  bunzCycleSnapshots,
  bunzLedgerEntries,
} from "@rabbitty/database-restaurant/schema";

/**
 * ── D2.1 · Foto por ciclo ───────────────────────────────────────────────────
 *
 * Cierra el ciclo con totales del LIBRO (no de `orders`) y una huella que
 * detecta ediciones posteriores. La posición es en unidades Bunz: no es dinero
 * ni deuda.
 *
 * Reglas:
 *  · emitted  = débitos de `reward`.
 *  · redeemed = débitos de `redemption`.
 *  · reversals = asientos de `reversal` (solo conteo, para auditoría).
 *  · opening  = cierre de la foto anterior; closing = opening + emitted - redeemed.
 *  · Idempotente por (negocio, inicio, fin): recalcular reemplaza la foto.
 */

export type CycleTotals = {
  emitted: number;
  redeemed: number;
  reversals: number;
  movements: number;
};

export type CycleSnapshotInput = {
  businessId: string;
  periodStart: Date;
  periodEnd: Date;
  opening: number;
  totals: CycleTotals;
};

const round2 = (v: number) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;

/** Huella estable de la foto (determinista, sin fechas locales). */
export function cycleHash(input: CycleSnapshotInput): string {
  const payload = [
    input.businessId,
    input.periodStart.toISOString(),
    input.periodEnd.toISOString(),
    round2(input.opening).toFixed(2),
    round2(input.totals.emitted).toFixed(2),
    round2(input.totals.redeemed).toFixed(2),
    round2(input.opening + input.totals.emitted - input.totals.redeemed).toFixed(2),
    input.totals.movements,
    input.totals.reversals,
  ].join("|");
  return crypto.createHash("sha256").update(payload).digest("hex").slice(0, 16);
}

export async function computeCycleTotals(
  db: any,
  input: { businessId: string; periodStart: Date; periodEnd: Date },
): Promise<CycleTotals> {
  const [row] = await db
    .select({
      emitted: sql<number>`coalesce(sum(case when ${bunzLedgerEntries.refType} = 'reward' and ${bunzLedgerEntries.direction} = 'debit' then ${bunzLedgerEntries.amount} else 0 end), 0)`,
      redeemed: sql<number>`coalesce(sum(case when ${bunzLedgerEntries.refType} = 'redemption' and ${bunzLedgerEntries.direction} = 'debit' then ${bunzLedgerEntries.amount} else 0 end), 0)`,
      reversals: sql<number>`coalesce(sum(case when ${bunzLedgerEntries.refType} = 'reversal' then 1 else 0 end), 0)`,
      movements: sql<number>`count(distinct ${bunzLedgerEntries.groupId})`,
    })
    .from(bunzLedgerEntries)
    .where(
      and(
        eq(bunzLedgerEntries.businessId, input.businessId),
        gte(bunzLedgerEntries.ts, input.periodStart),
        lt(bunzLedgerEntries.ts, input.periodEnd),
      ),
    );

  return {
    emitted: round2(Number(row?.emitted ?? 0)),
    redeemed: round2(Number(row?.redeemed ?? 0)),
    reversals: Number(row?.reversals ?? 0),
    movements: Number(row?.movements ?? 0),
  };
}

export async function saveCycleSnapshot(
  db: any,
  input: { businessId: string; periodStart: Date; periodEnd: Date },
) {
  const [previous] = await db
    .select({ closing: bunzCycleSnapshots.closing })
    .from(bunzCycleSnapshots)
    .where(
      and(
        eq(bunzCycleSnapshots.businessId, input.businessId),
        lte(bunzCycleSnapshots.periodEnd, input.periodStart),
      ),
    )
    .orderBy(desc(bunzCycleSnapshots.periodEnd))
    .limit(1);

  const opening = round2(Number(previous?.closing ?? 0));
  const totals = await computeCycleTotals(db, input);
  const closing = round2(opening + totals.emitted - totals.redeemed);
  const hash = cycleHash({ ...input, opening, totals });

  const [row] = await db
    .insert(bunzCycleSnapshots)
    .values({
      businessId: input.businessId,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      opening,
      emitted: totals.emitted,
      redeemed: totals.redeemed,
      closing,
      movements: totals.movements,
      hash,
    })
    .onConflictDoUpdate({
      target: [
        bunzCycleSnapshots.businessId,
        bunzCycleSnapshots.periodStart,
        bunzCycleSnapshots.periodEnd,
      ],
      set: {
        opening,
        emitted: totals.emitted,
        redeemed: totals.redeemed,
        closing,
        movements: totals.movements,
        hash,
      },
    })
    .returning();

  return { snapshot: row, totals, opening, closing, hash };
}

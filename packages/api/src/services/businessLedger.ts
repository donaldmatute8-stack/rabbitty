import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";
import { offerRedemptions } from "@rabbitty/database-core/schema";
import { branches, orders, payments, restaurants } from "@rabbitty/database-restaurant/schema";

/**
 * ── Mini contabilidad del afiliado (lectura) ────────────────────────────────
 *
 * “Lo del día” sin POS: ventas por método (Bunz, tarjeta, efectivo), propinas,
 * ticket promedio y canjes entregados. Solo lectura y solo del negocio.
 */
export type BusinessLedgerPayload = {
  success: true;
  range: "today" | "7d";
  business: { id: string; name: string; participationModel: string };
  totals: {
    sales: number;
    tips: number;
    count: number;
    avgTicket: number;
    bunz: number;
    card: number;
    cash: number;
  };
  redemptions: { count: number; bunz: number };
  sales: Array<{
    id: string;
    orderId: string | null;
    method: string;
    amount: number;
    tip: number;
    createdAt: Date | null;
  }>;
};

export async function getBusinessLedgerPayload(input: {
  business: { id: string; name: string; participationModel: string };
  range: "today" | "7d";
}): Promise<BusinessLedgerPayload> {
  const db = getCoreDb();
  const restaurantDb = getRestaurantDb();

  const now = new Date();
  const from = new Date(now);
  if (input.range === "7d") from.setDate(from.getDate() - 6);
  from.setHours(0, 0, 0, 0);

  const branchRows = await restaurantDb
    .select({ id: branches.id })
    .from(branches)
    .innerJoin(restaurants, eq(restaurants.id, branches.restaurantId))
    .where(eq(restaurants.businessId, input.business.id));
  const branchIds = branchRows.map((b) => b.id);

  const empty: BusinessLedgerPayload = {
    success: true,
    range: input.range,
    business: input.business,
    totals: { sales: 0, tips: 0, count: 0, avgTicket: 0, bunz: 0, card: 0, cash: 0 },
    redemptions: { count: 0, bunz: 0 },
    sales: [],
  };
  if (branchIds.length === 0) return empty;

  const rows = await restaurantDb
    .select({
      id: payments.id,
      orderId: payments.orderId,
      method: payments.method,
      amount: payments.amount,
      tip: payments.tipAmount,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .where(
      and(
        inArray(orders.branchId, branchIds),
        eq(payments.status, "COMPLETED"),
        gte(payments.createdAt, from),
      ),
    )
    .orderBy(desc(payments.createdAt))
    .limit(200);

  const totals = { sales: 0, tips: 0, count: 0, avgTicket: 0, bunz: 0, card: 0, cash: 0 };
  for (const row of rows) {
    const amount = Number(row.amount || 0);
    const tip = Number(row.tip || 0);
    totals.sales += amount;
    totals.tips += tip;
    totals.count += 1;
    if (row.method === "BUNZ") totals.bunz += amount;
    else if (row.method === "CASH") totals.cash += amount;
    else totals.card += amount;
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  totals.sales = r2(totals.sales);
  totals.tips = r2(totals.tips);
  totals.bunz = r2(totals.bunz);
  totals.card = r2(totals.card);
  totals.cash = r2(totals.cash);
  totals.avgTicket = totals.count > 0 ? r2(totals.sales / totals.count) : 0;

  const redemptions = await db
    .select({ bunzCost: offerRedemptions.bunzCost })
    .from(offerRedemptions)
    .where(
      and(
        eq(offerRedemptions.businessId, input.business.id),
        eq(offerRedemptions.status, "VALIDATED"),
        gte(offerRedemptions.validatedAt, from),
      ),
    )
    .limit(500);

  return {
    success: true,
    range: input.range,
    business: input.business,
    totals,
    redemptions: {
      count: redemptions.length,
      bunz: r2(redemptions.reduce((sum, r) => sum + Number(r.bunzCost || 0), 0)),
    },
    sales: rows.map((row) => ({
      id: row.id,
      orderId: row.orderId,
      method: row.method,
      amount: Number(row.amount || 0),
      tip: Number(row.tip || 0),
      createdAt: row.createdAt,
    })),
  };
}

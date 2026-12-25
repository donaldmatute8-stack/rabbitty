import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import { branches, orderItems, orders, restaurants } from "@rabbitty/database-restaurant/schema";

/**
 * ── Bandeja de pedidos del afiliado (lectura) ───────────────────────────────
 *
 * Sirve a cualquier nicho y modelo: pedidos de la app propia y de agregadores
 * (Uber Eats, Rappi, Didi) que ya entran como órdenes. No asume POS ni menú.
 */
export type BusinessOrdersPayload = {
  success: true;
  range: "today" | "7d";
  orders: Array<{
    id: string;
    status: string;
    channel: string | null;
    externalProvider: string | null;
    externalId: string | null;
    orderType: string | null;
    total: number;
    createdAt: Date | null;
    itemsCount: number;
  }>;
};

export async function getBusinessOrdersPayload(input: {
  businessId: string;
  range: "today" | "7d";
}): Promise<BusinessOrdersPayload> {
  const restaurantDb = getRestaurantDb();

  const branchRows = await restaurantDb
    .select({ id: branches.id })
    .from(branches)
    .innerJoin(restaurants, eq(restaurants.id, branches.restaurantId))
    .where(eq(restaurants.businessId, input.businessId));
  const branchIds = branchRows.map((b) => b.id);
  if (branchIds.length === 0) {
    return { success: true, range: input.range, orders: [] };
  }

  const from = new Date();
  if (input.range === "7d") from.setDate(from.getDate() - 6);
  from.setHours(0, 0, 0, 0);

  const rows = await restaurantDb
    .select({
      id: orders.id,
      status: orders.status,
      channel: orders.channel,
      externalProvider: orders.externalProvider,
      externalId: orders.externalId,
      orderType: orders.orderType,
      total: orders.total,
      createdAt: orders.createdAt,
      // Identificadores calificados a mano: en un `sql` correlacionado Drizzle
      // emite columnas sin tabla y `"id"` resolvía al `order_items.id` interno
      // (siempre 0 artículos). "orders"."id" es la correlación correcta.
      itemsCount: sql<number>`(
        SELECT COUNT(*)::int FROM "order_items" AS oi WHERE oi."orderId" = "orders"."id"
      )`,
    })
    .from(orders)
    .where(and(inArray(orders.branchId, branchIds), gte(orders.createdAt, from)))
    .orderBy(desc(orders.createdAt))
    .limit(100);

  return {
    success: true,
    range: input.range,
    orders: rows.map((row) => ({
      id: row.id,
      status: row.status,
      channel: row.channel,
      externalProvider: row.externalProvider,
      externalId: row.externalId,
      orderType: row.orderType,
      total: Number(row.total || 0),
      createdAt: row.createdAt,
      itemsCount: Number(row.itemsCount || 0),
    })),
  };
}

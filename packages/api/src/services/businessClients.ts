import { and, eq, inArray, isNotNull, notInArray, sql } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";
import { transactions, users } from "@rabbitty/database-core/schema";
import { branches, orders, restaurants } from "@rabbitty/database-restaurant/schema";

export type BusinessClientRow = {
  id: string;
  user: {
    firstName: string | null;
    lastName: string | null;
    username: string | null;
  };
  txs: number;
  orders: number;
  bunz: number;
  spent: number;
  lastVisit: string | null;
};

export type BusinessClientsPayload = {
  success: true;
  businessId: string;
  clients: BusinessClientRow[];
  totals: { clients: number; visits: number; bunz: number; spent: number };
};

/**
 * Clientes de un negocio para el portal (lectura): cruza recompensas
 * (transactions del negocio) y pedidos con customerId, sin exponer datos de
 * contacto sensibles. Vive en el API para respetar la frontera de importación
 * de apps cliente.
 */
export async function getBusinessClientsPayload(input: {
  businessId: string;
  limit?: number;
}): Promise<BusinessClientsPayload> {
  const db = getCoreDb();
  const restaurantDb = getRestaurantDb();
  const limit = Math.min(200, Math.max(1, Math.floor(Number(input.limit) || 100)));

  const branchRows = await restaurantDb
    .select({ id: branches.id })
    .from(branches)
    .innerJoin(restaurants, eq(restaurants.id, branches.restaurantId))
    .where(eq(restaurants.businessId, input.businessId));
  const branchIds = branchRows.map((b: { id: string }) => b.id);

  type Agg = {
    userId: string;
    txCount: number;
    bunz: number;
    txSpent: number;
    orderCount: number;
    orderSpent: number;
    lastVisit: Date | null;
  };
  const byUser = new Map<string, Agg>();

  const upsert = (userId: string) => {
    let row = byUser.get(userId);
    if (!row) {
      row = { userId, txCount: 0, bunz: 0, txSpent: 0, orderCount: 0, orderSpent: 0, lastVisit: null };
      byUser.set(userId, row);
    }
    return row;
  };

  const txRows = await db
    .select({
      userId: transactions.userId,
      txCount: sql<number>`count(*)::int`,
      bunz: sql<number>`coalesce(sum(case when ${transactions.status} in ('MINTED','COMPLETED') then ${transactions.bunzMinted} else 0 end), 0)::int`,
      spent: sql<number>`coalesce(sum(${transactions.fiatAmount}), 0)::float8`,
      lastAt: sql<Date | string | null>`max(${transactions.createdAt})`,
    })
    .from(transactions)
    .where(eq(transactions.businessId, input.businessId))
    .groupBy(transactions.userId)
    .limit(500);

  for (const row of txRows) {
    if (!row.userId) continue;
    const agg = upsert(row.userId);
    agg.txCount = Number(row.txCount || 0);
    agg.bunz = Number(row.bunz || 0);
    agg.txSpent = Number(row.spent || 0);
    if (row.lastAt) agg.lastVisit = new Date(row.lastAt);
  }

  if (branchIds.length > 0) {
    const orderRows = await restaurantDb
      .select({
        userId: orders.customerId,
        orderCount: sql<number>`count(*)::int`,
        spent: sql<number>`coalesce(sum(${orders.total}), 0)::float8`,
        lastAt: sql<Date | string | null>`max(${orders.createdAt})`,
      })
      .from(orders)
      .where(
        and(
          inArray(orders.branchId, branchIds),
          isNotNull(orders.customerId),
          notInArray(orders.status, ["CANCELLED", "VOID", "VOIDED", "EXPIRED"]),
        ),
      )
      .groupBy(orders.customerId)
      .limit(500);

    for (const row of orderRows) {
      if (!row.userId) continue;
      const agg = upsert(row.userId);
      agg.orderCount = Number(row.orderCount || 0);
      agg.orderSpent = Number(row.spent || 0);
      const at = row.lastAt ? new Date(row.lastAt) : null;
      if (at && (!agg.lastVisit || at > agg.lastVisit)) agg.lastVisit = at;
    }
  }

  const ids = Array.from(byUser.keys());
  const userMap = new Map<string, { firstName: string | null; lastName: string | null; username: string | null }>();
  if (ids.length > 0) {
    const userRows = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        username: users.username,
      })
      .from(users)
      .where(inArray(users.id, ids));
    for (const u of userRows) userMap.set(u.id, u);
  }

  const allClients: BusinessClientRow[] = ids
    .map((id) => {
      const agg = byUser.get(id)!;
      const u = userMap.get(id);
      const visits = Math.max(agg.txCount, agg.orderCount, 1);
      const spent = agg.orderSpent > 0 ? agg.orderSpent : agg.txSpent;
      return {
        id,
        user: {
          firstName: u?.firstName ?? null,
          lastName: u?.lastName ?? null,
          username: u?.username ?? null,
        },
        txs: visits,
        orders: agg.orderCount,
        bunz: agg.bunz,
        spent: Math.round(spent * 100) / 100,
        lastVisit: agg.lastVisit ? agg.lastVisit.toISOString() : null,
      };
    })
    .sort((a, b) => {
      const av = a.lastVisit ? Date.parse(a.lastVisit) : 0;
      const bv = b.lastVisit ? Date.parse(b.lastVisit) : 0;
      return bv - av;
    });

  const clients = allClients.slice(0, limit);
  return {
    success: true,
    businessId: input.businessId,
    clients,
    totals: {
      clients: allClients.length,
      visits: clients.reduce((s, c) => s + c.txs, 0),
      bunz: clients.reduce((s, c) => s + c.bunz, 0),
      spent: Math.round(clients.reduce((s, c) => s + c.spent, 0) * 100) / 100,
    },
  };
}

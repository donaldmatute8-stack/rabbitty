import { and, desc, eq, gte, gt, inArray, isNull, sql } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";
import { ownedBusinesses } from "@rabbitty/database-core/schema";
import {
  orders,
  orderItems,
  menuItems,
  branches,
  restaurants,
} from "@rabbitty/database-restaurant/schema";
import {
  deriveOrderStage,
  ORDER_STAGE_META,
  orderStageStepIndex,
  ORDER_FIRST_STEPS,
  type OrderStage,
} from "@rabbitty/events";
import { describeError } from "@rabbitty/core/describeError";

/**
 * ── Pedidos activos del Rabbitter (gateway) ─────────────────────────────────
 *
 * Portado de `telegram-miniapp/src/app/api/orders/active/route.ts` (Fase 1).
 * Solo lectura: no cobra, no descuenta Bunz ni cambia estados. La ventana es
 * de 24 h y sin `voidReason`, así la tarjeta muere sola cuando ya no aplica.
 */
export async function getOrdersActivePayload(userId: string) {
  const db = getCoreDb();
  const restaurantDb = getRestaurantDb();

  try {
    const rows = await restaurantDb
      .select({
        id: orders.id,
        branchId: orders.branchId,
        status: orders.status,
        orderType: orders.orderType,
        total: orders.total,
        bunzPaid: orders.bunzPaid,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(
        and(
          eq(orders.customerId, userId),
          // Las cuentas enviadas al móvil no son pedidos: no aparecen en el
          // seguimiento (solo en /pay y en el historial).
          eq(orders.billOnly, false),
          // Los borradores en $0 (vincular Rabbitter) no son pedidos.
          gt(orders.total, 0),
          inArray(orders.status, ["PENDING", "PENDING_PAYMENT", "CASH_PAYMENT_REQUESTED", "PAID"]),
          gte(orders.createdAt, sql`(now() AT TIME ZONE 'UTC') - interval '24 hours'`),
          isNull(orders.voidReason),
        ),
      )
      .orderBy(desc(orders.createdAt))
      .limit(6);

    if (rows.length === 0) return { success: true as const, orders: [] };

    const orderIds = rows.map((o) => o.id);

    // items con estatus de KDS (fuente de la etapa)
    const itemRows = await restaurantDb
      .select({
        orderId: orderItems.orderId,
        name: menuItems.name,
        quantity: orderItems.quantity,
        status: orderItems.status,
      })
      .from(orderItems)
      .leftJoin(menuItems, eq(orderItems.menuItemId, menuItems.id))
      .where(and(inArray(orderItems.orderId, orderIds), sql`${orderItems.voidedAt} IS NULL`));

    const itemsByOrder = new Map<
      string,
      Array<{ name: string; quantity: number; status: string | null }>
    >();
    for (const row of itemRows) {
      const list = itemsByOrder.get(row.orderId) ?? [];
      list.push({ name: row.name ?? "Producto", quantity: row.quantity, status: row.status });
      itemsByOrder.set(row.orderId, list);
    }

    // identidad del negocio: branch → restaurant → ownedBusinesses (core)
    const branchIds = Array.from(
      new Set(rows.map((o) => o.branchId).filter((x): x is string => !!x)),
    );
    const bizByBranch = new Map<string, { businessId: string; restaurantName: string }>();
    if (branchIds.length > 0) {
      const branchRows = await restaurantDb
        .select({
          branchId: branches.id,
          businessId: restaurants.businessId,
          restaurantName: restaurants.name,
        })
        .from(branches)
        .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
        .where(inArray(branches.id, branchIds));
      for (const b of branchRows) {
        if (b.businessId) bizByBranch.set(b.branchId, b as never);
      }
    }

    const businessIds = Array.from(new Set(Array.from(bizByBranch.values()).map((b) => b.businessId)));
    const bizInfo =
      businessIds.length > 0
        ? await db
            .select({
              id: ownedBusinesses.id,
              name: ownedBusinesses.name,
              logoUrl: ownedBusinesses.logoUrl,
            })
            .from(ownedBusinesses)
            .where(inArray(ownedBusinesses.id, businessIds))
        : [];
    const bizMap = new Map(bizInfo.map((b) => [b.id, b]));

    const payload = rows
      // H-PERSIST: la comanda-borrador (solo vínculo, sin productos) NO es un
      // pedido del Rabbitter — no debe pintar tarjeta de seguimiento.
      // Tampoco los pedidos ya entregados: al completarse desaparecen de la
      // barra superior y de la tarjeta del feed.
      .filter((o) => (itemsByOrder.get(o.id)?.length ?? 0) > 0)
      .filter((o) => {
        const items = itemsByOrder.get(o.id) ?? [];
        return deriveOrderStage({ order: { status: o.status }, items }) !== "DONE";
      })
      .map((o) => {
        const items = itemsByOrder.get(o.id) ?? [];
        const stage: OrderStage = deriveOrderStage({ order: { status: o.status }, items });
        const meta = ORDER_STAGE_META[stage];
        const biz = o.branchId ? bizByBranch.get(o.branchId) : undefined;
        const info = biz ? bizMap.get(biz.businessId) : undefined;
        return {
          orderId: o.id,
          status: o.status,
          orderType: o.orderType,
          branchId: o.branchId,
          businessId: biz?.businessId ?? null,
          businessName: info?.name ?? biz?.restaurantName ?? "Rabbitty",
          logoUrl: info?.logoUrl ?? null,
          total: Number(o.total ?? 0),
          createdAt: o.createdAt,
          stage,
          stageLabel: meta.label,
          stageStep: orderStageStepIndex(stage),
          stageCount: ORDER_FIRST_STEPS.length,
          itemsSummary: items.map((it) => `${it.quantity}× ${it.name}`),
        };
      });

    return { success: true as const, orders: payload };
  } catch (error) {
    // Sólo la causa real, no la query completa con sus params: este endpoint lo
    // sondea la app cada pocos segundos y una base caída llenaba los logs.
    console.error("[ORDERS ACTIVE ERROR]", describeError(error));
    throw error;
  }
}

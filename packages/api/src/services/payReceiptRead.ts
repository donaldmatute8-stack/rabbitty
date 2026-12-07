import { and, asc, eq } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import {
  orders,
  payments,
  orderItems,
  menuItems,
  branches,
  restaurants,
} from "@rabbitty/database-restaurant/schema";

/**
 * ── Comprobante / estado de una cuenta (gateway) ────────────────────────────
 *
 * Portado de `telegram-miniapp/src/app/api/pay/receipt/route.ts` (Fase 1).
 * Solo lectura: no cobra ni cambia estados. La propiedad se valida igual que
 * antes (solo el cliente de la orden, o su dueño si es anónima).
 */
export type PayReceiptResult =
  | { status: 404 }
  | { status: 403 }
  | {
      status: 200;
      payload: {
        ok: true;
        settled: boolean;
        order: {
          id: string;
          status: string;
          total: number;
          tip: number;
          bunzPaid: number;
          createdAt: Date | null;
        };
        businessName: string | null;
        branchName: string | null;
        paid: number;
        payments: Array<{
          id: string;
          method: string;
          verificationMethod: string | null;
          amount: number;
          tipAmount: number;
          reference: string | null;
          createdAt: Date | null;
        }>;
        items: Array<{ id: string; name: string; quantity: number; totalPrice: number }>;
      };
    };

export async function getPayReceiptPayload(
  orderId: string,
  callerId: string,
): Promise<PayReceiptResult> {
  const restaurantDb = getRestaurantDb();

  const [order] = await restaurantDb.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return { status: 404 };

  // Solo el cliente de la orden (o su dueño si es anónima) puede ver el detalle.
  if (order.customerId && String(order.customerId) !== String(callerId)) {
    return { status: 403 };
  }

  const paymentRows = await restaurantDb
    .select({
      id: payments.id,
      method: payments.method,
      amount: payments.amount,
      tipAmount: payments.tipAmount,
      status: payments.status,
      verificationMethod: payments.verificationMethod,
      reference: payments.reference,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(and(eq(payments.orderId, orderId), eq(payments.status, "COMPLETED")));

  const itemRows = await restaurantDb
    .select({
      id: orderItems.id,
      quantity: orderItems.quantity,
      totalPrice: orderItems.totalPrice,
      name: menuItems.name,
    })
    .from(orderItems)
    .leftJoin(menuItems, eq(menuItems.id, orderItems.menuItemId))
    .where(eq(orderItems.orderId, orderId))
    .orderBy(asc(orderItems.sortOrder));

  const [branch] = await restaurantDb
    .select({ name: branches.name, restaurantId: branches.restaurantId })
    .from(branches)
    .where(eq(branches.id, order.branchId))
    .limit(1);

  const [restaurant] = branch?.restaurantId
    ? await restaurantDb
        .select({ name: restaurants.name })
        .from(restaurants)
        .where(eq(restaurants.id, branch.restaurantId))
        .limit(1)
    : [];

  const paid = paymentRows.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const total = Number(order.total || 0);
  const settledStatuses = new Set(["COMPLETED", "PAID"]);
  const settled = settledStatuses.has(String(order.status)) || (total > 0 && paid + 0.005 >= total);

  return {
    status: 200,
    payload: {
      ok: true,
      settled,
      order: {
        id: order.id,
        status: order.status,
        total,
        tip: Number(order.tip || 0),
        bunzPaid: Number(order.bunzPaid || 0),
        createdAt: order.createdAt,
      },
      businessName: restaurant?.name || branch?.name || null,
      branchName: branch?.name || null,
      paid,
      payments: paymentRows.map((p) => ({
        id: p.id,
        method: p.method,
        verificationMethod: p.verificationMethod,
        amount: Number(p.amount || 0),
        tipAmount: Number(p.tipAmount || 0),
        reference: p.reference,
        createdAt: p.createdAt,
      })),
      items: itemRows
        .filter((i) => Number(i.totalPrice || 0) > 0)
        .map((i) => ({
          id: i.id,
          name: i.name || "Producto",
          quantity: Number(i.quantity || 1),
          totalPrice: Number(i.totalPrice || 0),
        })),
    },
  };
}

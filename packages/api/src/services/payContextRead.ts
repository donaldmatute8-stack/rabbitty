import { eq } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";
import { users } from "@rabbitty/database-core/schema";
import { branches, orders, restaurants } from "@rabbitty/database-restaurant/schema";

/**
 * ── Contexto mínimo para abrir un pago (gateway) ────────────────────────────
 *
 * Portado de `telegram-miniapp/src/app/api/pay/context/route.ts` (Fase 1).
 * Solo lectura: no crea pagos ni modifica la orden.
 *
 * Devuelve lo mínimo para la pantalla de confirmación:
 *  · si la cuenta es del usuario que está pagando,
 *  · el nombre visible del dueño (para que nunca se pague "a ciegas" la
 *    cuenta de otra persona),
 *  · negocio, total y si ya está liquidada.
 *
 * Nunca expone teléfono, correo ni historial. El token de flujo (`flow`) NO se
 * firma aquí: su secreto vive en la app y se añade en el borde de la app.
 */
export type PayContextResult =
  | { status: 404 }
  | {
      status: 200;
      payload: {
        ok: true;
        isOwner: boolean;
        ownerName: string | null;
        businessName: string | null;
        total: number;
        settled: boolean;
      };
    };

export async function getPayContextPayload(
  orderId: string,
  callerId: string,
): Promise<PayContextResult> {
  const db = getCoreDb();
  const restaurantDb = getRestaurantDb();

  const [order] = await restaurantDb
    .select({
      id: orders.id,
      status: orders.status,
      total: orders.total,
      customerId: orders.customerId,
      customerName: orders.customerName,
      branchId: orders.branchId,
    })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!order) return { status: 404 };

  const isOwner = !order.customerId || order.customerId === callerId;
  const settled = ["COMPLETED", "PAID", "CANCELLED", "VOID", "VOIDED", "EXPIRED"].includes(
    String(order.status),
  );

  let ownerName: string | null = null;
  if (!isOwner && order.customerId) {
    const [owner] = await db
      .select({
        firstName: users.firstName,
        lastName: users.lastName,
        username: users.username,
      })
      .from(users)
      .where(eq(users.id, order.customerId))
      .limit(1);
    const full = [owner?.firstName, owner?.lastName].filter(Boolean).join(" ").trim();
    ownerName = full || owner?.username || order.customerName || "otro Rabbitter";
  }

  let businessName: string | null = null;
  if (order.branchId) {
    const [branch] = await restaurantDb
      .select({ restaurantId: branches.restaurantId })
      .from(branches)
      .where(eq(branches.id, order.branchId))
      .limit(1);
    if (branch?.restaurantId) {
      const [rest] = await restaurantDb
        .select({ name: restaurants.name })
        .from(restaurants)
        .where(eq(restaurants.id, branch.restaurantId))
        .limit(1);
      businessName = rest?.name ?? null;
    }
  }

  return {
    status: 200,
    payload: {
      ok: true,
      isOwner,
      ownerName,
      businessName,
      total: Number(order.total ?? 0),
      settled,
    },
  };
}

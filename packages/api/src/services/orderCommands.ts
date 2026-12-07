import { and, eq } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import { orders, tableSessions } from "@rabbitty/database-restaurant/schema";
import { withOrderMutation } from "./orderIntegrity";

/**
 * ── Comandos de orden (canal interno) ───────────────────────────────────────
 *
 * Primer corte de escrituras de la Fase 1. A diferencia de las lecturas, un
 * comando SÍ modifica estado: por eso vive detrás del secreto interno y exige
 * la identidad que la app ya verificó (`x-rabbitty-user`), y la autorización se
 * resuelve aquí contra la orden (nunca se confía en el cliente).
 *
 * `requestCash` porta `telegram-miniapp/src/app/api/pos/request-cash`:
 *  · solo el comensal de la mesa o el dueño de la orden puede pedirla,
 *  · es idempotente por estado (si ya se pidió o está cobrada, no escribe),
 *  · la mutación pasa por `withOrderMutation` (bloqueo + bitácora).
 *
 * No cobra ni mueve Bunz: solo marca la orden para que el POS la cobre.
 */

export type RequestCashResult =
  | { status: 200; body: { success: true; status: string; already?: boolean; total?: number } }
  | { status: 400 | 403 | 404; body: { success: false; error: string } };

export async function requestCashPayment(input: {
  orderId: string;
  userId: string;
}): Promise<RequestCashResult> {
  const restaurantDb = getRestaurantDb();
  const orderId = String(input.orderId || "").trim();
  if (!orderId) {
    return { status: 400, body: { success: false, error: "orderId requerido" } };
  }

  const [order] = await restaurantDb.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) {
    return { status: 404, body: { success: false, error: "Orden no encontrada" } };
  }

  // Autorización: la orden debe ser de una mesa reclamada por ESTE comensal
  // (o no tener dueño aún y él tener la sesión de la mesa abierta).
  const [session] = await restaurantDb
    .select()
    .from(tableSessions)
    .where(and(eq(tableSessions.tableId, order.tableId || ""), eq(tableSessions.status, "OPEN")))
    .limit(1);
  const ownsViaSession = session?.customerId === input.userId;
  const ownsViaOrder = order.customerId === input.userId;
  if (!ownsViaSession && !ownsViaOrder) {
    return { status: 403, body: { success: false, error: "Esta cuenta pertenece a otro comensal" } };
  }

  if (order.status === "COMPLETED" || order.status === "CASH_PAYMENT_REQUESTED") {
    return {
      status: 200,
      body: { success: true, status: order.status, already: true },
    };
  }

  await restaurantDb.transaction(async (tx: any) => {
    await withOrderMutation(
      tx,
      { orderId, type: "CASH_REQUESTED", actor: { staffId: null, terminalId: null } },
      async (_o: any, _c: any) => {
        await tx
          .update(orders)
          .set({ status: "CASH_PAYMENT_REQUESTED", updatedAt: new Date() })
          .where(eq(orders.id, orderId));
      },
    );
  });

  return {
    status: 200,
    body: {
      success: true,
      status: "CASH_PAYMENT_REQUESTED",
      total: Number(order.total || 0),
    },
  };
}

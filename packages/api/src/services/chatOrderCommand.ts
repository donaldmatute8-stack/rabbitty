import { eq } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import { orders, branches, restaurants } from "@rabbitty/database-restaurant/schema";
import { withOrderCreate } from "./orderIntegrity";

/**
 * ── Comando: crear la orden de un pedido por chat ───────────────────────────
 *
 * Portado de `telegram-miniapp/src/app/api/chat/order/route.ts` (Fase 1,
 * escrituras). Solo crea la orden en el POS: el mensaje, la conversación y la
 * notificación siguen en la app, que es su dueña.
 *
 * La sucursal se resuelve aquí con la misma regla de siempre (producción,
 * activa, no Sandbox). La creación pasa por `withOrderCreate` (ADR-018), así
 * que la orden nace con su evento de integridad.
 */
export type CreateChatOrderResult =
  | { status: 200; body: { success: true; posOrderId: string; branchId: string } }
  | { status: 404; body: { success: false; error: string } };

export async function createChatOrder(input: {
  businessId: string;
  userId: string;
  orderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  deliveryAddress?: string | null;
  notes: string;
}): Promise<CreateChatOrderResult> {
  const restaurantDb = getRestaurantDb();

  const branchRows = await restaurantDb
    .select({ id: branches.id, name: branches.name, isActive: branches.isActive })
    .from(branches)
    .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
    .where(eq(restaurants.businessId, input.businessId));

  const activeBranchRows = branchRows.filter((b) => b.isActive !== false);
  const branch =
    activeBranchRows.find((b) => !/sandbox|entrenamiento|prueba|test/i.test(b.name || "")) ??
    activeBranchRows[0] ??
    branchRows[0];

  if (!branch?.id) {
    return { status: 404, body: { success: false, error: "Comercio sin sucursal activa" } };
  }

  const orderType =
    input.orderType === "DINE_IN" || input.orderType === "DELIVERY" ? input.orderType : "TAKEAWAY";

  const created = await restaurantDb.transaction(async (tx: any) =>
    withOrderCreate(tx, { actor: { staffId: null, terminalId: null } }, async () => {
      const [row] = await tx
        .insert(orders)
        .values({
          branchId: branch.id,
          customerId: input.userId,
          orderType,
          status: "PENDING",
          subtotal: 0,
          tax: 0,
          discount: 0,
          tip: 0,
          total: 0,
          notes: String(input.notes || "").slice(0, 500),
          deliveryAddress:
            orderType === "DELIVERY"
              ? (input.deliveryAddress || "").trim().slice(0, 300) || null
              : null,
        })
        .returning({ id: orders.id });
      return row;
    }),
  );

  return {
    status: 200,
    body: { success: true, posOrderId: created.id, branchId: branch.id },
  };
}

import { eq } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import {
  orders,
  orderItems,
  branches,
  restaurants,
} from "@rabbitty/database-restaurant/schema";
import { ownedBusinesses } from "@rabbitty/database-core/schema";
import { computeOrderTotals } from "./checkoutMath";
import { computePlatformCommission } from "./platformCommission";

/**
 * ── Comando: crear la orden del checkout ────────────────────────────────────
 *
 * Última pieza de la inversión del checkout: el API crea la orden y los ítems;
 * la app se queda con lo que es suyo (sesión, notificaciones y el cobro Bunz/
 * tarjeta, que aún viven allí).
 *
 * Se activa por negocio sandbox desde la app (Ka13) hasta que la inversión se
 * extienda; en 626 sigue el flujo local. La idempotencia es la misma clave
 * única (`orders.idempotencyKey`): si la orden ya existe, se devuelve esa.
 */
export type CreateCheckoutOrderInput = {
  userId: string;
  branchId: string;
  tableId?: string | null;
  items: Array<{ id: string; price: number; quantity: number; notes?: string | null }>;
  orderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  deliveryAddress?: string | null;
  deliveryAddressData?: unknown;
  tip?: number;
  deliveryFee?: number;
  paymentMethod?: string;
  idempotencyKey?: string | null;
};

/**
 * Validación de líneas del pedido. El comando no confía en el cliente: precio
 * finito y no negativo, cantidad entera positiva y acotada, y un máximo de
 * líneas. Evita totales negativos o `NaN` por líneas manipuladas.
 */
export function validateOrderItems(
  items: Array<{ price: number; quantity: number }>,
): string | null {
  if (!Array.isArray(items) || items.length === 0) return "El carrito está vacío.";
  if (items.length > 100) return "Demasiados artículos en el pedido.";
  for (const item of items) {
    const price = Number(item?.price);
    const quantity = Number(item?.quantity);
    if (!Number.isFinite(price) || price < 0) return "Precio inválido en el pedido.";
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 999) {
      return "Cantidad inválida en el pedido.";
    }
  }
  return null;
}

export type CreateCheckoutOrderResult =
  | {
      status: 200;
      body: {
        success: true;
        orderId: string;
        total: number;
        subtotal: number;
        tax: number;
        commissionCents: number;
        idempotent?: boolean;
      };
    }
  | { status: 400 | 404; body: { success: false; error: string } };

export async function createCheckoutOrder(
  input: CreateCheckoutOrderInput,
): Promise<CreateCheckoutOrderResult> {
  const restaurantDb = getRestaurantDb();

  const items = Array.isArray(input.items) ? input.items : [];
  const invalid = validateOrderItems(items);
  if (invalid) {
    return { status: 400, body: { success: false, error: invalid } };
  }

  // Idempotencia: misma clave → misma orden, sin duplicar.
  if (input.idempotencyKey) {
    const [prior] = await restaurantDb
      .select({
        id: orders.id,
        status: orders.status,
        total: orders.total,
        subtotal: orders.subtotal,
        tax: orders.tax,
      })
      .from(orders)
      .where(eq(orders.idempotencyKey, input.idempotencyKey))
      .limit(1);
    if (prior?.id) {
      return {
        status: 200,
        body: {
          success: true,
          orderId: prior.id,
          total: Number(prior.total || 0),
          subtotal: Number(prior.subtotal || 0),
          tax: Number(prior.tax || 0),
          commissionCents: 0,
          idempotent: true,
        },
      };
    }
  }

  const [cfg] = await restaurantDb
    .select({
      platformCommission: restaurants.platformCommission,
      sandbox: ownedBusinesses.sandbox,
    })
    .from(branches)
    .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
    .leftJoin(ownedBusinesses, eq(ownedBusinesses.id, restaurants.businessId))
    .where(eq(branches.id, input.branchId))
    .limit(1);

  if (!cfg) {
    return { status: 404, body: { success: false, error: "Sucursal no encontrada." } };
  }

  const grandTotal = items.reduce(
    (sum, i) => sum + Number(i.price) * Number(i.quantity),
    0,
  );
  if (!(grandTotal > 0)) {
    return {
      status: 400,
      body: { success: false, error: "El pedido no tiene monto. Agrega productos con precio." },
    };
  }

  const totals = computeOrderTotals({
    itemsTotal: grandTotal,
    tip: Number(input.tip) || 0,
    deliveryFee: Number(input.deliveryFee) || 0,
  });

  const totalCents = Math.round(totals.total * 100);
  const commission = computePlatformCommission({
    grossCents: totalCents,
    // Un pago con Bunz cubre el pedido completo al crearse.
    bunzCents: input.paymentMethod === "BUNZ" ? totalCents : 0,
    fromApp: true,
    config: cfg.platformCommission as Parameters<typeof computePlatformCommission>[0]["config"],
  });

  const orderType =
    input.orderType === "DINE_IN" || input.orderType === "DELIVERY" ? input.orderType : "TAKEAWAY";

  try {
    // Orden + ítems en una sola transacción: nunca queda una orden sin líneas.
    const created = await restaurantDb.transaction(async (tx: any) => {
      const [row] = await tx
      .insert(orders)
      .values({
        branchId: input.branchId,
        tableId: input.tableId || null,
        customerId: input.userId,
        subtotal: totals.subtotal,
        tax: totals.tax,
        tip: Number(input.tip) || 0,
        deliveryFee: Number(input.deliveryFee) || 0,
        total: totals.total,
        channel: "APP",
        commissionBaseCents: commission.baseCents,
        commissionPct: commission.pct,
        commissionCents: commission.cents,
        status: "PENDING_PAYMENT",
        orderType,
        deliveryAddress: input.deliveryAddress ?? null,
        deliveryAddressData: (input.deliveryAddressData ?? null) as never,
        idempotencyKey: input.idempotencyKey ?? null,
      })
      .returning({ id: orders.id });

      if (!row?.id) throw new Error("No se pudo crear la orden");

      await tx.insert(orderItems).values(
        items.map((i) => ({
          orderId: row.id,
          menuItemId: i.id,
          quantity: Number(i.quantity),
          unitPrice: Number(i.price),
          totalPrice: Number(i.price) * Number(i.quantity),
          notes: i.notes || null,
        })),
      );

      return row;
    });

    return {
      status: 200,
      body: {
        success: true,
        orderId: created.id,
        total: totals.total,
        subtotal: totals.subtotal,
        tax: totals.tax,
        commissionCents: commission.cents,
      },
    };
  } catch (err: unknown) {
    // Carrera con la misma clave: otra petición ganó el índice único.
    const message = err instanceof Error ? err.message : String(err);
    if (input.idempotencyKey && (message.includes("23505") || message.includes("duplicate"))) {
      const [prior] = await restaurantDb
        .select({ id: orders.id, total: orders.total })
        .from(orders)
        .where(eq(orders.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (prior?.id) {
        return {
          status: 200,
          body: {
            success: true,
            orderId: prior.id,
            total: Number(prior.total || 0),
            subtotal: 0,
            tax: 0,
            commissionCents: 0,
            idempotent: true,
          },
        };
      }
    }
    throw err;
  }
}

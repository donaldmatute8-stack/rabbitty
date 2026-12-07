import { eq } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import { branches, restaurants } from "@rabbitty/database-restaurant/schema";
import { computeOrderTotals } from "./checkoutMath";
import { computePlatformCommission } from "./platformCommission";

/**
 * ── Vista previa del checkout (modo sombra) ─────────────────────────────────
 *
 * NO escribe nada. Recalcula con el dominio del API lo que el checkout de la
 * app calcula localmente, para comparar cifra a cifra con tráfico real antes
 * de invertir la topología (que el API cree la orden).
 *
 * Se limita a lo que se puede comparar sin efectos: totales (IVA incluido),
 * propina, envío y comisión de plataforma congelada. La resolución de sucursal
 * la sigue haciendo la app y se pasa ya resuelta.
 */
export type PreviewCheckoutInput = {
  branchId: string;
  itemsTotal: number;
  tip?: number;
  deliveryFee?: number;
  paymentMethod: "CASH" | "BUNZ" | "CARD" | string;
};

export type PreviewCheckoutResult = {
  success: true;
  branchId: string;
  totals: { subtotal: number; tax: number; total: number };
  commission: { baseCents: number; pct: number; cents: number };
};

export async function previewCheckoutOrder(
  input: PreviewCheckoutInput,
): Promise<PreviewCheckoutResult> {
  const restaurantDb = getRestaurantDb();

  const [cfg] = await restaurantDb
    .select({
      platformCommission: restaurants.platformCommission,
    })
    .from(branches)
    .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
    .where(eq(branches.id, input.branchId))
    .limit(1);

  const totals = computeOrderTotals({
    itemsTotal: Number(input.itemsTotal) || 0,
    tip: Number(input.tip) || 0,
    deliveryFee: Number(input.deliveryFee) || 0,
  });

  const totalCents = Math.round(totals.total * 100);
  const commission = computePlatformCommission({
    grossCents: totalCents,
    // Un pago con Bunz cubre el pedido completo al crearse; el resto de
    // métodos deja la base completa (se ajusta al cobrar en el POS).
    bunzCents: input.paymentMethod === "BUNZ" ? totalCents : 0,
    fromApp: true,
    config: cfg?.platformCommission as Parameters<typeof computePlatformCommission>[0]["config"],
  });

  return {
    success: true,
    branchId: input.branchId,
    totals,
    commission: {
      baseCents: commission.baseCents,
      pct: commission.pct,
      cents: commission.cents,
    },
  };
}

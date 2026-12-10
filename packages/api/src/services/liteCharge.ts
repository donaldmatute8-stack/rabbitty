import { and, eq } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";
import { ownedBusinesses, niches } from "@rabbitty/database-core/schema";
import {
  branches,
  restaurants,
  merchantPaymentAccounts,
  orders,
} from "@rabbitty/database-restaurant/schema";
import { computeOrderTotals } from "./checkoutMath";
import { withOrderCreate } from "./orderIntegrity";
import { resolveBusinessCapabilities } from "./businessCapabilities";
import { payLinkBaseUrl, payUrlFor } from "./payLinkToken";

/**
 * ── Cobro LITE con Rabbitty Pay (monto libre) ───────────────────────────────
 *
 * Un afiliado LITE cobra con tarjeta sin POS ni menú: se crea una orden de
 * **monto libre** y se devuelve un enlace firmado para que el cliente pague
 * desde su app. No toca el checkout POS ni `pay/setup`.
 *
 * Requisitos:
 *  · capacidad `rabbityPay` activa (default: apagada en LITE),
 *  · sucursal con Stripe Connect y `chargesEnabled`.
 *
 * Idempotencia: `orders.idempotencyKey`. Un reintento devuelve la misma orden
 * y el mismo enlace; nunca cobra dos veces.
 */

export type LiteChargeResult =
  | {
      status: 200;
      body: {
        success: true;
        orderId: string;
        total: number;
        subtotal: number;
        tax: number;
        payUrl: string;
        idempotent?: boolean;
      };
    }
  | {
      status: 400 | 404 | 409;
      body: { success: false; code: string; error: string };
    };

const MIN_AMOUNT = 10;
const MAX_AMOUNT = 5000;

export async function createLiteCharge(input: {
  businessId: string;
  amount: number;
  description?: string | null;
  idempotencyKey?: string | null;
  appointmentId?: string | null;
}): Promise<LiteChargeResult> {
  const amount = Math.round((Number(input.amount) + Number.EPSILON) * 100) / 100;
  if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    return {
      status: 400,
      body: {
        success: false,
        code: "INVALID_AMOUNT",
        error: `El monto debe estar entre $${MIN_AMOUNT} y $${MAX_AMOUNT}.`,
      },
    };
  }

  const db = getCoreDb();
  const restaurantDb = getRestaurantDb();

  type BizRow = {
    id: string;
    name: string;
    participationModel: string | null;
    capabilities: unknown;
    niche: string | null;
  };
  let biz: BizRow | undefined;
  try {
    [biz] = await db
      .select({
        id: ownedBusinesses.id,
        name: ownedBusinesses.name,
        participationModel: ownedBusinesses.participationModel,
        capabilities: ownedBusinesses.capabilities,
        niche: ownedBusinesses.niche,
      })
      .from(ownedBusinesses)
      .where(eq(ownedBusinesses.id, input.businessId))
      .limit(1);
  } catch {
    const [fallback] = await db
      .select({
        id: ownedBusinesses.id,
        name: ownedBusinesses.name,
        participationModel: ownedBusinesses.participationModel,
        niche: ownedBusinesses.niche,
      })
      .from(ownedBusinesses)
      .where(eq(ownedBusinesses.id, input.businessId))
      .limit(1);
    biz = fallback ? { ...fallback, capabilities: null } : undefined;
  }
  if (!biz) {
    return { status: 404, body: { success: false, code: "NO_BUSINESS", error: "Negocio no encontrado." } };
  }

  let nicheCapabilities: Record<string, unknown> | null = null;
  if (biz.niche) {
    const [niche] = await db
      .select({ capabilities: niches.capabilities })
      .from(niches)
      .where(eq(niches.id, biz.niche))
      .limit(1);
    nicheCapabilities = (niche?.capabilities as Record<string, unknown> | null) ?? null;
  }
  const caps = resolveBusinessCapabilities({
    participationModel: biz.participationModel,
    capabilities: (biz.capabilities as Record<string, unknown> | null) ?? null,
    nicheCapabilities,
  });
  if (!caps.rabbityPay) {
    return {
      status: 409,
      body: {
        success: false,
        code: "RABBITY_PAY_DISABLED",
        error: "Este negocio no tiene cobro con tarjeta habilitado.",
      },
    };
  }

  // Sucursal de producción (la misma regla del resto del ecosistema).
  const branchRows = await restaurantDb
    .select({ id: branches.id, name: branches.name, isActive: branches.isActive })
    .from(branches)
    .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
    .where(eq(restaurants.businessId, biz.id));
  const active = branchRows.filter((b) => b.isActive !== false);
  const branch =
    active.find((b) => !/sandbox|entrenamiento|prueba|test/i.test(b.name || "")) ??
    active[0] ??
    null;
  if (!branch) {
    return { status: 409, body: { success: false, code: "NO_BRANCH", error: "El negocio aún no tiene sucursal activa." } };
  }

  const [account] = await restaurantDb
    .select({ chargesEnabled: merchantPaymentAccounts.chargesEnabled })
    .from(merchantPaymentAccounts)
    .where(eq(merchantPaymentAccounts.branchId, branch.id))
    .limit(1);
  if (!account?.chargesEnabled) {
    return {
      status: 409,
      body: {
        success: false,
        code: "CONNECT_REQUIRED",
        error: "Conecta Stripe para cobrar con tarjeta. Mientras tanto, puedes cobrar con Bunz.",
      },
    };
  }

  // Idempotencia: misma clave → misma orden y mismo enlace.
  const key = input.idempotencyKey
    ? `lite_${biz.id}_${String(input.idempotencyKey).slice(0, 80)}`
    : null;
  if (key) {
    const [prior] = await restaurantDb
      .select({ id: orders.id, total: orders.total, subtotal: orders.subtotal, tax: orders.tax })
      .from(orders)
      .where(eq(orders.idempotencyKey, key))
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
          payUrl: payUrlFor(payLinkBaseUrl(), prior.id),
          idempotent: true,
        },
      };
    }
  }

  const totals = computeOrderTotals({ itemsTotal: amount });

  try {
    // ADR-018: la escritura de órdenes pasa por el helper (bloqueo + bitácora).
    const created = await restaurantDb.transaction(async (tx: any) =>
      withOrderCreate(tx, { actor: { staffId: null, terminalId: null } }, async () => {
        const [row] = await tx
          .insert(orders)
          .values({
            branchId: branch.id,
            orderType: "TAKEAWAY",
            status: "PENDING_PAYMENT",
            channel: "APP",
            subtotal: totals.subtotal,
            tax: totals.tax,
            tip: 0,
            deliveryFee: 0,
            total: totals.total,
            // El marcador `appointment:<id>` permite conciliar la seña cuando
            // el pago se confirma (reconcileOrderCashback).
            notes: (input.appointmentId
              ? `appointment:${input.appointmentId}|${String(input.description || "Seña")}`
              : String(input.description || "Cobro con tarjeta (LITE)")).slice(0, 200),
            idempotencyKey: key,
          })
          .returning({ id: orders.id });
        return row;
      }),
    );

    if (!created?.id) throw new Error("No se pudo crear el cobro");

    return {
      status: 200,
      body: {
        success: true,
        orderId: created.id,
        total: totals.total,
        subtotal: totals.subtotal,
        tax: totals.tax,
        payUrl: payUrlFor(payLinkBaseUrl(), created.id),
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (key && (message.includes("23505") || message.includes("duplicate"))) {
      const [prior] = await restaurantDb
        .select({ id: orders.id, total: orders.total, subtotal: orders.subtotal, tax: orders.tax })
        .from(orders)
        .where(eq(orders.idempotencyKey, key))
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
            payUrl: payUrlFor(payLinkBaseUrl(), prior.id),
            idempotent: true,
          },
        };
      }
    }
    throw err;
  }
}

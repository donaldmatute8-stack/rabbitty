import { eq } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";
import {
  branches,
  restaurants,
  merchantPaymentAccounts,
} from "@rabbitty/database-restaurant/schema";
import { ownedBusinesses, niches } from "@rabbitty/database-core/schema";
import { resolveBusinessCapabilities } from "./businessCapabilities";

/**
 * ── Capacidades de pago por negocio (gateway) ───────────────────────────────
 *
 * Portado de `telegram-miniapp/src/app/api/pay/capabilities/route.ts` (Fase 1).
 * Solo lee estado: no cobra, no descuenta Bunz ni crea órdenes.
 *
 * La UI no debe asumir rieles: pregunta capacidades y muestra u oculta cada
 * opción con su motivo. El checkout sigue siendo la autoridad final y
 * recalcula todo; esto únicamente evita ofrecer una opción que va a fallar.
 */
export async function getPayCapabilitiesPayload(businessId: string | null) {
  const db = getCoreDb();
  const restaurantDb = getRestaurantDb();

  let cardAvailable = false;
  let cardReason: string | null = "Elige un negocio para ver si acepta tarjeta.";
  let bunzAvailable = true;
  let bunzReason: string | null = null;

  if (businessId) {
    // Misma regla que checkout: sucursal activa de PRODUCCIÓN (no Sandbox).
    const rows = await restaurantDb
      .select({ id: branches.id, name: branches.name, isActive: branches.isActive })
      .from(branches)
      .innerJoin(restaurants, eq(branches.restaurantId, restaurants.id))
      .where(eq(restaurants.businessId, businessId));

    const active = rows.filter((b) => b.isActive !== false);
    const production =
      active.find((b) => !/sandbox|entrenamiento|prueba|test/i.test(b.name || "")) ??
      active[0] ??
      null;

    if (!production) {
      cardAvailable = false;
      cardReason = "Este negocio aún no tiene sucursal activa para cobrar con tarjeta.";
    } else {
      const [account] = await restaurantDb
        .select({
          chargesEnabled: merchantPaymentAccounts.chargesEnabled,
          provider: merchantPaymentAccounts.provider,
        })
        .from(merchantPaymentAccounts)
        .where(eq(merchantPaymentAccounts.branchId, production.id))
        .limit(1);

      cardAvailable = Boolean(account?.chargesEnabled);
      cardReason = cardAvailable
        ? null
        : "El negocio todavía no termina su alta de cobros con tarjeta.";
    }

    // Tolerante al orden de despliegue: si la migración de `capabilities`
    // todavía no corrió, se usan los defaults del modelo y nadie se cae.
    type BizRow = {
      acceptsBunz: boolean | null;
      participationModel: string | null;
      capabilities: unknown;
      niche: string | null;
    };
    let biz: BizRow | undefined;
    try {
      [biz] = await db
        .select({
          acceptsBunz: ownedBusinesses.acceptsBunz,
          participationModel: ownedBusinesses.participationModel,
          capabilities: ownedBusinesses.capabilities,
          niche: ownedBusinesses.niche,
        })
        .from(ownedBusinesses)
        .where(eq(ownedBusinesses.id, businessId))
        .limit(1);
    } catch {
      const [fallback] = await db
        .select({
          acceptsBunz: ownedBusinesses.acceptsBunz,
          participationModel: ownedBusinesses.participationModel,
          niche: ownedBusinesses.niche,
        })
        .from(ownedBusinesses)
        .where(eq(ownedBusinesses.id, businessId))
        .limit(1);
      biz = fallback ? { ...fallback, capabilities: null } : undefined;
    }

    // Capacidades por negocio: un LITE sin `rabbityPay` no ofrece tarjeta,
    // aunque su Connect estuviera listo. Bunz siempre está disponible.
    let nicheCapabilities: Record<string, unknown> | null = null;
    if (biz?.niche) {
      const [niche] = await db
        .select({ capabilities: niches.capabilities })
        .from(niches)
        .where(eq(niches.id, biz.niche))
        .limit(1);
      nicheCapabilities = (niche?.capabilities as Record<string, unknown> | null) ?? null;
    }
    const caps = resolveBusinessCapabilities({
      participationModel: biz?.participationModel,
      capabilities: (biz?.capabilities as Record<string, unknown> | null) ?? null,
      nicheCapabilities,
    });

    // Sin registro (p. ej. sucursal suelta) se conserva el comportamiento
    // anterior: Bunz disponible. Con registro manda el flag del negocio.
    bunzAvailable = biz ? biz.acceptsBunz !== false : true;
    bunzReason = bunzAvailable ? null : "Este negocio aún no acepta Bunz.";

    if (!caps.rabbityPay) {
      cardAvailable = false;
      cardReason = "Este negocio no tiene cobro con tarjeta habilitado.";
    }
  }

  return {
    success: true as const,
    businessId,
    methods: {
      cash: {
        id: "CASH",
        label: "Pagar en caja",
        hint: "Te esperamos en caja. La cocina arranca al cobrar.",
        available: true,
      },
      bunz: {
        id: "BUNZ",
        label: "Pagar con Bunz",
        hint: bunzAvailable
          ? "Se descuenta de tu saldo al confirmar."
          : "Este negocio aún no acepta Bunz.",
        available: bunzAvailable,
        reason: bunzReason,
      },
      card: {
        id: "CARD",
        label: "Rabbitty Pay · tarjeta",
        hint: cardAvailable ? "Pago seguro con tarjeta desde la app." : "No disponible por ahora.",
        available: cardAvailable,
        reason: cardReason,
      },
    },
  };
}

import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  membershipPlans,
  membershipPlanVersions,
  membershipSubscriptions,
  ownedBusinesses,
} from "@/db/schema";
import { restaurantDb } from "@/db/restaurant";
import { branches, orders, restaurants } from "@rabbitty/database-restaurant/schema";
import { getAuthenticatedUser } from "@/lib/serverAuth";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

/**
 * ── /api/pay/membership ── Detección PASIVA de membresía al pagar una cuenta.
 *
 * Solo lectura: si el comensal tiene una membresía ACTIVE en el negocio de la
 * orden, el sheet muestra un aviso sutil ("muéstrala en caja para aplicar tu
 * beneficio"). No aplica ni consume beneficios, no crea pagos y no cambia el
 * estado de la orden.
 *
 * Privacidad: si la orden pertenece a otro Rabbitter, la respuesta es
 * `hasMembership:false` sin revelar nada de esa persona.
 */
export async function GET(req: NextRequest) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const rate = await checkRateLimit(`pay_mem:${caller.id}`, 60, 60);
    if (!rate.allowed) {
      return NextResponse.json({ ok: true, hasMembership: false });
    }

    const orderId = new URL(req.url).searchParams.get("orderId");
    if (!orderId) return NextResponse.json({ error: "orderId requerido" }, { status: 400 });

    const [order] = await restaurantDb
      .select({ branchId: orders.branchId, customerId: orders.customerId, status: orders.status })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!order) return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });

    // La membresía solo se insinúa a quien paga SU propia cuenta. Si la orden es
    // de otro Rabbitter no mostramos nada (ni su nombre ni su plan).
    if (order.customerId && order.customerId !== caller.id) {
      return NextResponse.json({ ok: true, hasMembership: false }, { headers: { "Cache-Control": "no-store" } });
    }

    // branch → restaurant → business (misma resolución que memberships.myBusinessForContext)
    let businessId: string | null = null;
    if (order.branchId) {
      const [branch] = await restaurantDb
        .select({ restaurantId: branches.restaurantId })
        .from(branches)
        .where(eq(branches.id, order.branchId))
        .limit(1);
      if (branch?.restaurantId) {
        const [rest] = await restaurantDb
          .select({ businessId: restaurants.businessId })
          .from(restaurants)
          .where(eq(restaurants.id, branch.restaurantId))
          .limit(1);
        businessId = rest?.businessId ?? null;
      }
    }

    if (!businessId) {
      return NextResponse.json({ ok: true, hasMembership: false }, { headers: { "Cache-Control": "no-store" } });
    }

    const rows = await db
      .select({
        planName: membershipPlans.name,
        periodEnd: membershipSubscriptions.currentPeriodEnd,
        noExpiration: membershipSubscriptions.noExpiration,
      })
      .from(membershipSubscriptions)
      .leftJoin(
        membershipPlanVersions,
        eq(membershipPlanVersions.id, membershipSubscriptions.planVersionId),
      )
      .leftJoin(membershipPlans, eq(membershipPlans.id, membershipPlanVersions.planId))
      .where(and(
        eq(membershipSubscriptions.userId, caller.id),
        eq(membershipSubscriptions.businessId, businessId),
        eq(membershipSubscriptions.status, "ACTIVE"),
      ))
      .limit(1);

    const now = new Date();
    const active = rows.find(
      (row) => row.noExpiration || !row.periodEnd || new Date(row.periodEnd).getTime() > now.getTime(),
    );

    if (!active) {
      return NextResponse.json({ ok: true, hasMembership: false }, { headers: { "Cache-Control": "no-store" } });
    }

    const [business] = await db
      .select({ name: ownedBusinesses.name })
      .from(ownedBusinesses)
      .where(eq(ownedBusinesses.id, businessId))
      .limit(1);

    return NextResponse.json(
      {
        ok: true,
        hasMembership: true,
        planName: active.planName || "Membership",
        businessName: business?.name || null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    // Un fallo aquí NUNCA debe bloquear el pago: el sheet simplemente no muestra el aviso.
    console.error("[PAY MEMBERSHIP ERROR]", error);
    return NextResponse.json({ ok: true, hasMembership: false }, { status: 200 });
  }
}

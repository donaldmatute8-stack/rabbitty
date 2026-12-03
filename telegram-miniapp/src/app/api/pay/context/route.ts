import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { restaurantDb } from "@/db/restaurant";
import { branches, orders, restaurants } from "@rabbitty/database-restaurant/schema";
import { getAuthenticatedUser } from "@/lib/serverAuth";
import { checkRateLimit } from "@/lib/rateLimit";
import { signPayFlow } from "@/lib/payFlowToken";

export const runtime = "nodejs";

/**
 * ── /api/pay/context ── Contexto mínimo para abrir un pago desde la app.
 *
 * Devuelve solo lo necesario para la pantalla de confirmación:
 *  · si la cuenta es del usuario que está pagando,
 *  · el nombre visible del dueño (para que nunca se pague "a ciegas" la
 *    cuenta de otra persona),
 *  · negocio, total y si ya está liquidada.
 *
 * Nunca expone teléfono, correo ni historial. No crea pagos ni modifica la orden.
 */
export async function GET(req: NextRequest) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const rate = await checkRateLimit(`pay_ctx:${caller.id}`, 60, 60);
    if (!rate.allowed) {
      return NextResponse.json({ error: "Demasiadas solicitudes. Espera un momento." }, { status: 429 });
    }

    const orderId = new URL(req.url).searchParams.get("orderId");
    if (!orderId) return NextResponse.json({ error: "orderId requerido" }, { status: 400 });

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

    if (!order) return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });

    const isOwner = !order.customerId || order.customerId === caller.id;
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

    return NextResponse.json(
      {
        ok: true,
        isOwner,
        ownerName,
        businessName,
        total: Number(order.total ?? 0),
        settled,
        // Token de flujo (5 min): lo exige /accept para registrar la
        // aceptación atada a esta orden y a este usuario.
        flow: signPayFlow(order.id, caller.id),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[PAY CONTEXT ERROR]", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

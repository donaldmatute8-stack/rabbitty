import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { LEGAL_VERSION } from "@rabbitty/legal";
import { restaurantDb } from "@/db/restaurant";
import { orderEvents, orders } from "@rabbitty/database-restaurant/schema";
import { getAuthenticatedUser } from "@/lib/serverAuth";
import { checkRateLimit } from "@/lib/rateLimit";
import { verifyPayFlow } from "@/lib/payFlowToken";

export const runtime = "nodejs";

/**
 * ── /api/pay/third-party/accept ── Evidencia de aceptación de los Términos de
 * Pago de Cuentas de Terceros.
 *
 * Se escribe en la bitácora append-only de la orden (`order_events`) con la
 * versión exacta del documento, quién acepta y cuándo. La clave de idempotencia
 * evita duplicados si el usuario reintenta.
 *
 * No cobra, no modifica la orden ni expone datos. Si la cuenta es del propio
 * pagador, responde ok sin escribir (no hay pago por terceros).
 */
export async function POST(req: NextRequest) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const rate = await checkRateLimit(`pay_tp_accept:${caller.id}`, 10, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Demasiados intentos. Espera un momento y reintenta." },
        { status: 429 },
      );
    }

    const body = await req.json().catch(() => null);
    const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
    const flow = typeof body?.flow === "string" ? body.flow : "";
    if (!orderId) return NextResponse.json({ error: "orderId requerido" }, { status: 400 });
    // Solo se registra una aceptación emitida por esta pantalla de contexto
    // para esta orden y este usuario (evita escrituras "a ciegas").
    if (!verifyPayFlow(orderId, caller.id, flow)) {
      return NextResponse.json(
        { error: "Vuelve a abrir la cuenta para aceptar los términos." },
        { status: 409 },
      );
    }

    const [order] = await restaurantDb
      .select({
        id: orders.id,
        status: orders.status,
        version: orders.version,
        customerId: orders.customerId,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!order) return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });

    const settled = ["COMPLETED", "PAID", "CANCELLED", "VOID", "VOIDED", "EXPIRED"].includes(
      String(order.status),
    );
    if (settled) {
      return NextResponse.json({ error: "La cuenta ya está cerrada." }, { status: 409 });
    }

    // Cuenta propia o anónima: no hay tercero al que proteger.
    if (!order.customerId || order.customerId === caller.id) {
      return NextResponse.json({ ok: true, recorded: false });
    }

    const version = Number(order.version ?? 0);
    await restaurantDb
      .insert(orderEvents)
      .values({
        orderId: order.id,
        type: "THIRD_PARTY_TERMS_ACCEPTED",
        versionBefore: version,
        versionAfter: version,
        idempotencyKey: `tp_terms_${caller.id}_${order.id}_${LEGAL_VERSION}`,
        payload: {
          doc: "pago-terceros",
          version: LEGAL_VERSION,
          acceptedAt: new Date().toISOString(),
          payerUserId: caller.id,
        },
      })
      .onConflictDoNothing();

    return NextResponse.json({ ok: true, recorded: true, version: LEGAL_VERSION });
  } catch (error) {
    console.error("[PAY THIRD PARTY ACCEPT ERROR]", error);
    return NextResponse.json({ error: "No se pudo registrar la aceptación." }, { status: 500 });
  }
}

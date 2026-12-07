import { NextRequest, NextResponse } from "next/server";
import { callInternalReadDetailed } from "@/lib/internalPay";
import { getAuthenticatedUser } from "@/lib/serverAuth";
import { checkRateLimit } from "@/lib/rateLimit";
import { signPayFlow } from "@/lib/payFlowToken";

/**
 * ── /api/pay/context ── Contexto mínimo para abrir un pago desde la app.
 *
 * Fase 1: la lectura vive en el API (`kind=pay-context`). Aquí se conservan
 * las dos cosas que son del borde de la app y no deben salir de ella:
 *   · el rate limit por Rabbitter,
 *   · la firma del token de flujo (`signPayFlow`), que exige /accept.
 *
 * Si el gateway falla se reutiliza la última copia buena 2 min (siempre con un
 * `flow` recién firmado); sin copia, 503. No crea pagos ni modifica la orden.
 */
export const runtime = "nodejs";

const STALE_TTL_MS = 2 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 6000;

type ContextPayload = Record<string, unknown> & { ok?: boolean };

const lastGood = new Map<string, { payload: ContextPayload; at: number }>();

export async function GET(req: NextRequest) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const rate = await checkRateLimit(`pay_ctx:${caller.id}`, 60, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "Demasiadas solicitudes. Espera un momento." },
        { status: 429 },
      );
    }

    const orderId = new URL(req.url).searchParams.get("orderId");
    if (!orderId) return NextResponse.json({ error: "orderId requerido" }, { status: 400 });

    const query = new URLSearchParams({ kind: "pay-context", orderId });
    const result = await callInternalReadDetailed(
      `reads?${query.toString()}`,
      GATEWAY_TIMEOUT_MS,
      caller.id,
    );

    if (result?.status === 404) {
      lastGood.delete(`${caller.id}|${orderId}`);
      return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });
    }

    let payload: ContextPayload | null = null;
    if (
      result &&
      result.status >= 200 &&
      result.status < 300 &&
      result.body?.ok === true
    ) {
      payload = result.body as ContextPayload;
      lastGood.set(`${caller.id}|${orderId}`, { payload, at: Date.now() });
    } else {
      const stale = lastGood.get(`${caller.id}|${orderId}`);
      if (stale && Date.now() - stale.at < STALE_TTL_MS) payload = stale.payload;
    }

    if (!payload) {
      return NextResponse.json(
        { error: "No pudimos abrir el pago. Intenta de nuevo." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        ...payload,
        // Token de flujo (5 min): lo exige /accept para registrar la
        // aceptación atada a esta orden y a este usuario. Se firma aquí.
        flow: signPayFlow(orderId, caller.id),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[PAY CONTEXT ERROR]", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

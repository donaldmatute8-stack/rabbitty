import { NextResponse } from "next/server";
import { requestCashPayment } from "@rabbitty/api/services/orderCommands";
import { internalUserId, isInternalAuthorized } from "@rabbitty/core/internalChannel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ── Comandos internos (app → admin) ─────────────────────────────────────────
 *
 * A diferencia de `/api/internal/reads`, aquí SÍ se escribe. Reglas:
 *  · Secreto servidor-a-servidor obligatorio (`x-pay-secret`).
 *  · Identidad obligatoria y ya verificada por la app (`x-rabbitty-user`).
 *  · `kind` contra lista cerrada; el cuerpo nunca se registra en logs.
 *  · Toda autorización se resuelve aquí contra la orden.
 *
 *   POST /api/internal/commands  { "kind": "request-cash", "orderId": "…" }
 */
export async function POST(req: Request) {
  if (!isInternalAuthorized(req.headers)) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    kind?: string;
    orderId?: string;
  };

  if (body.kind !== "request-cash") {
    return NextResponse.json({ ok: false, error: "Comando desconocido." }, { status: 400 });
  }

  const userId = internalUserId(req.headers);
  if (!userId) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }

  try {
    const result = await requestCashPayment({
      orderId: String(body.orderId || ""),
      userId,
    });
    return NextResponse.json(result.body, {
      status: result.status,
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    console.error("[INTERNAL_COMMANDS] request-cash falló:", error);
    return NextResponse.json(
      { success: false, error: "No se pudo pedir la cuenta" },
      { status: 500, headers: { "cache-control": "private, no-store" } },
    );
  }
}

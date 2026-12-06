import { NextResponse } from "next/server";
import { getFeedPayload } from "@rabbitty/api/services/feedRead";
import { isInternalAuthorized } from "@rabbitty/core/internalChannel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ── Lecturas internas (app → admin) ─────────────────────────────────────────
 *
 * Gateway de Fase 1: la app deja de consultar la base para el feed y pide esta
 * lectura al admin con el secreto interno. Datos públicos del catálogo; la
 * autorización es servidor-a-servidor (x-pay-secret), nunca del cliente.
 */
export async function GET(req: Request) {
  if (!isInternalAuthorized(req.headers)) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }
  try {
    const payload = await getFeedPayload();
    return NextResponse.json(payload, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    console.error("[INTERNAL_READS] feed falló:", error);
    return NextResponse.json({ ok: false, error: "Lectura no disponible." }, { status: 500 });
  }
}

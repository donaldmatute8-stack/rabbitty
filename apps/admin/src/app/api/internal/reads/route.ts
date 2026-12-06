import { NextResponse } from "next/server";
import { getFeedPayload } from "@rabbitty/api/services/feedRead";
import { getBusinessPayload } from "@rabbitty/api/services/businessRead";
import { isInternalAuthorized } from "@rabbitty/core/internalChannel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ── Lecturas internas (app → admin) ─────────────────────────────────────────
 *
 * Gateway de Fase 1: la app deja de consultar la base y pide estas lecturas al
 * admin con el secreto interno. Datos públicos del catálogo; la autorización es
 * servidor-a-servidor (x-pay-secret), nunca del cliente.
 *
 *   GET /api/internal/reads                      → feed
 *   GET /api/internal/reads?kind=business&id=…   → detalle/menú
 *          (&branchId, &table, &lat, &lng se reenvían tal cual)
 */
export async function GET(req: Request) {
  if (!isInternalAuthorized(req.headers)) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") || "feed";

  try {
    if (kind === "business") {
      const id = url.searchParams.get("id");
      if (!id) {
        return NextResponse.json({ ok: false, error: "Falta el id." }, { status: 400 });
      }
      const payload = await getBusinessPayload(id, url.searchParams);
      if (!payload) {
        return NextResponse.json({ error: "Business not found" }, { status: 404 });
      }
      return NextResponse.json(payload, {
        headers: { "cache-control": "private, no-store" },
      });
    }

    if (kind !== "feed") {
      return NextResponse.json({ ok: false, error: "Lectura desconocida." }, { status: 400 });
    }

    const payload = await getFeedPayload();
    return NextResponse.json(payload, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    console.error(`[INTERNAL_READS] ${kind} falló:`, error);
    return NextResponse.json({ ok: false, error: "Lectura no disponible." }, { status: 500 });
  }
}

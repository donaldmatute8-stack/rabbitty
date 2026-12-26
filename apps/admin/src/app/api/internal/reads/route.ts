import { NextResponse } from "next/server";
import { getFeedPayload } from "@rabbitty/api/services/feedRead";
import { getBusinessPayload } from "@rabbitty/api/services/businessRead";
import { getBunzDiscoverPayload } from "@rabbitty/api/services/bunzDiscoverRead";
import { getPosMenuPayload } from "@rabbitty/api/services/posMenuRead";
import { getPayCapabilitiesPayload } from "@rabbitty/api/services/payCapabilities";
import { getRabbitChairSlotPayload } from "@rabbitty/api/services/rabbitChairSlot";
import { getOrdersActivePayload } from "@rabbitty/api/services/ordersActiveRead";
import { getTrackPayload } from "@rabbitty/api/services/trackRead";
import { getPayContextPayload } from "@rabbitty/api/services/payContextRead";
import { getPayReceiptPayload } from "@rabbitty/api/services/payReceiptRead";
import { getHistoryPayload } from "@rabbitty/api/services/historyRead";
import { internalUserId, isInternalAuthorized } from "@rabbitty/core/internalChannel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ── Lecturas internas (app → admin) ─────────────────────────────────────────
 *
 * Gateway de Fase 1: la app deja de consultar la base y pide estas lecturas al
 * admin con el secreto interno. La autorización es servidor-a-servidor
 * (x-pay-secret), nunca del cliente. La identidad, cuando aplica, llega en
 * `x-rabbitty-user` y solo después de que la app verificó su propia sesión.
 *
 *   GET /api/internal/reads                        → feed
 *   GET /api/internal/reads?kind=business&id=…     → detalle/menú
 *          (&branchId, &table, &lat, &lng se reenvían tal cual)
 *   GET /api/internal/reads?kind=bunz&lat&lng&q    → descubrimiento Bunz
 *          (x-rabbitty-user opcional: cambia el saldo y los canjes)
 *   GET /api/internal/reads?kind=pos-menu&tableId= → carta por mesa
 *   GET /api/internal/reads?kind=pay-capabilities&businessId= → rieles de pago
 *   GET /api/internal/reads?kind=rabbit-chair-slot&activationId=
 *          (x-rabbitty-user obligatorio: el pase es de ese Rabbitter)
 *   GET /api/internal/reads?kind=orders-active
 *          (x-rabbitty-user obligatorio: solo sus pedidos)
 *   GET /api/internal/reads?kind=track&orderId= → seguimiento público
 *   GET /api/internal/reads?kind=pay-context&orderId=
 *          (x-rabbitty-user obligatorio: contexto de pago de ese Rabbitter)
 *   GET /api/internal/reads?kind=pay-receipt&orderId=
 *          (x-rabbitty-user obligatorio: comprobante de su cuenta)
 *   GET /api/internal/reads?kind=history
 *          (x-rabbitty-user obligatorio: ledger Bunz + pagos fiat propios)
 */
export async function GET(req: Request) {
  if (!isInternalAuthorized(req.headers)) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") || "feed";
  const noStore = { "cache-control": "private, no-store" } as const;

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
      return NextResponse.json(payload, { headers: noStore });
    }

    if (kind === "bunz") {
      // `Number(null)` y `Number("")` dan 0: sin ubicación real el feed recibía
      // lat=0,lng=0 y pintaba "11599.7 km". Solo aceptamos coordenadas reales.
      const toCoord = (value: string | null, min: number, max: number) => {
        if (value == null) return undefined;
        const trimmed = value.trim();
        if (!trimmed) return undefined;
        const n = Number(trimmed);
        if (!Number.isFinite(n) || n < min || n > max) return undefined;
        return n;
      };
      const payload = await getBunzDiscoverPayload({
        lat: toCoord(url.searchParams.get("lat"), -90, 90),
        lng: toCoord(url.searchParams.get("lng"), -180, 180),
        q: url.searchParams.get("q") || "",
        userId: internalUserId(req.headers),
      });
      return NextResponse.json(payload, { headers: noStore });
    }

    if (kind === "history") {
      const userId = internalUserId(req.headers);
      if (!userId) {
        return NextResponse.json({ error: "No autenticado" }, { status: 401 });
      }
      const payload = await getHistoryPayload(userId);
      return NextResponse.json(payload, { headers: noStore });
    }

    if (kind === "orders-active") {
      const userId = internalUserId(req.headers);
      if (!userId) {
        return NextResponse.json(
          { success: false, error: "No autenticado" },
          { status: 401 },
        );
      }
      const payload = await getOrdersActivePayload(userId);
      return NextResponse.json(payload, { headers: noStore });
    }

    if (kind === "track") {
      const orderId = url.searchParams.get("orderId")?.trim() || "";
      if (!orderId) {
        return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
      }
      const payload = await getTrackPayload(orderId);
      if (!payload) {
        return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
      }
      return NextResponse.json(payload, { headers: noStore });
    }

    if (kind === "pay-context" || kind === "pay-receipt") {
      const userId = internalUserId(req.headers);
      if (!userId) {
        return NextResponse.json({ error: "No autenticado" }, { status: 401 });
      }
      const orderId = url.searchParams.get("orderId")?.trim() || "";
      if (!orderId) {
        return NextResponse.json(
          { error: "orderId requerido" },
          { status: 400 },
        );
      }

      if (kind === "pay-context") {
        const result = await getPayContextPayload(orderId, userId);
        if (result.status === 404) {
          return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });
        }
        return NextResponse.json(result.payload, { headers: noStore });
      }

      const result = await getPayReceiptPayload(orderId, userId);
      if (result.status === 404) {
        return NextResponse.json(
          { ok: false, error: "Orden no encontrada" },
          { status: 404 },
        );
      }
      if (result.status === 403) {
        return NextResponse.json(
          { ok: false, error: "Esta cuenta no es tuya" },
          { status: 403 },
        );
      }
      return NextResponse.json(result.payload, { headers: noStore });
    }

    if (kind === "pay-capabilities") {
      const businessId = url.searchParams.get("businessId")?.trim() || null;
      const payload = await getPayCapabilitiesPayload(businessId);
      return NextResponse.json(payload, { headers: noStore });
    }

    if (kind === "rabbit-chair-slot") {
      const userId = internalUserId(req.headers);
      if (!userId) {
        return NextResponse.json({ error: "No autenticado" }, { status: 401 });
      }
      const activationId = url.searchParams.get("activationId")?.trim() || "";
      if (!activationId) {
        return NextResponse.json({ error: "activationId requerido" }, { status: 400 });
      }
      const payload = await getRabbitChairSlotPayload(userId, activationId);
      return NextResponse.json(payload, { headers: noStore });
    }

    if (kind === "pos-menu") {
      const tableId = url.searchParams.get("tableId");
      if (!tableId) {
        return NextResponse.json(
          { success: false, error: "tableId is required" },
          { status: 400 },
        );
      }
      const payload = await getPosMenuPayload(tableId);
      if (!payload) {
        return NextResponse.json({ success: false, error: "Mesa no encontrada" }, { status: 404 });
      }
      return NextResponse.json(payload, { headers: noStore });
    }

    if (kind !== "feed") {
      return NextResponse.json({ ok: false, error: "Lectura desconocida." }, { status: 400 });
    }

    const payload = await getFeedPayload();
    return NextResponse.json(payload, { headers: noStore });
  } catch (error) {
    console.error(`[INTERNAL_READS] ${kind} falló:`, error);
    return NextResponse.json({ ok: false, error: "Lectura no disponible." }, { status: 500 });
  }
}

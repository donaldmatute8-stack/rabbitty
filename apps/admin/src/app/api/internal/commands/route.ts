import { NextResponse } from "next/server";
import { requestCashPayment } from "@rabbitty/api/services/orderCommands";
import { createChatOrder } from "@rabbitty/api/services/chatOrderCommand";
import { previewCheckoutOrder } from "@rabbitty/api/services/checkoutPreview";
import { createCheckoutOrder } from "@rabbitty/api/services/checkoutCommand";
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
 *   POST /api/internal/commands  { "kind": "create-chat-order", "businessId": "…",
 *                                   "orderType": "TAKEAWAY", "notes": "…" }
 *   POST /api/internal/commands  { "kind": "preview-checkout", … }  (solo calcula)
 *   POST /api/internal/commands  { "kind": "create-checkout-order", … }
 */
export async function POST(req: Request) {
  if (!isInternalAuthorized(req.headers)) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    kind?: string;
    orderId?: string;
    businessId?: string;
    branchId?: string;
    itemsTotal?: number;
    tip?: number;
    deliveryFee?: number;
    paymentMethod?: string;
    orderType?: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
    deliveryAddress?: string;
    deliveryAddressData?: unknown;
    notes?: string;
    tableId?: string | null;
    items?: Array<{ id: string; price: number; quantity: number; notes?: string | null }>;
    idempotencyKey?: string | null;
  };

  const ALLOWED = [
    "request-cash",
    "create-chat-order",
    "preview-checkout",
    "create-checkout-order",
  ] as const;
  if (!body.kind || !(ALLOWED as readonly string[]).includes(body.kind)) {
    return NextResponse.json({ ok: false, error: "Comando desconocido." }, { status: 400 });
  }

  const userId = internalUserId(req.headers);
  if (!userId) {
    return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
  }

  try {
    if (body.kind === "create-checkout-order") {
      const branchId = String(body.branchId || "").trim();
      if (!branchId || !Array.isArray(body.items) || body.items.length === 0) {
        return NextResponse.json(
          { success: false, error: "Faltan sucursal o artículos." },
          { status: 400, headers: { "cache-control": "private, no-store" } },
        );
      }
      const result = await createCheckoutOrder({
        userId,
        branchId,
        tableId: body.tableId ?? null,
        items: body.items,
        orderType: body.orderType ?? "TAKEAWAY",
        deliveryAddress: body.deliveryAddress ?? null,
        deliveryAddressData: body.deliveryAddressData ?? null,
        tip: Number(body.tip) || 0,
        deliveryFee: Number(body.deliveryFee) || 0,
        paymentMethod: String(body.paymentMethod || "CASH"),
        idempotencyKey: body.idempotencyKey ?? null,
      });
      return NextResponse.json(result.body, {
        status: result.status,
        headers: { "cache-control": "private, no-store" },
      });
    }

    if (body.kind === "preview-checkout") {
      const branchId = String(body.branchId || "").trim();
      if (!branchId) {
        return NextResponse.json(
          { success: false, error: "Falta la sucursal." },
          { status: 400, headers: { "cache-control": "private, no-store" } },
        );
      }
      const preview = await previewCheckoutOrder({
        branchId,
        itemsTotal: Number(body.itemsTotal) || 0,
        tip: Number(body.tip) || 0,
        deliveryFee: Number(body.deliveryFee) || 0,
        paymentMethod: String(body.paymentMethod || "CASH"),
      });
      return NextResponse.json(preview, {
        headers: { "cache-control": "private, no-store" },
      });
    }

    if (body.kind === "create-chat-order") {
      const businessId = String(body.businessId || "").trim();
      const notes = String(body.notes || "").trim();
      if (!businessId || !notes) {
        return NextResponse.json(
          { success: false, error: "Faltan parámetros" },
          { status: 400, headers: { "cache-control": "private, no-store" } },
        );
      }
      const result = await createChatOrder({
        businessId,
        userId,
        orderType: body.orderType ?? "TAKEAWAY",
        deliveryAddress: body.deliveryAddress ?? null,
        notes,
      });
      return NextResponse.json(result.body, {
        status: result.status,
        headers: { "cache-control": "private, no-store" },
      });
    }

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

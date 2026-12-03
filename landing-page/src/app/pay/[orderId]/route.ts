import { NextRequest, NextResponse } from "next/server";

/**
 * Puente de pago en el dominio con Universal Links.
 *
 * El POS y las notificaciones comparten `https://www.rabbitty.me/pay/<id>`:
 * - Si el comensal tiene la app, iOS la abre directo (AASA declara /pay/*) y
 *   el pago ocurre in-app.
 * - Si no la tiene (o es Android sin App Links verificados), este puente
 *   manda al navegador a la página de pago del admin.
 *
 * No expone datos: solo reenvía el UUID.
 */
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  const { orderId } = await context.params;
  const base =
    process.env.RABBITTY_PAY_ADMIN_URL?.replace(/\/+$/, "") ||
    "https://admin.rabbitty.me";
  const token = _req.nextUrl.searchParams.get("t");
  const target = new URL(
    `/pay/${encodeURIComponent(orderId)}${token ? `?t=${encodeURIComponent(token)}` : ""}`,
    base,
  );
  return NextResponse.redirect(target, 307);
}

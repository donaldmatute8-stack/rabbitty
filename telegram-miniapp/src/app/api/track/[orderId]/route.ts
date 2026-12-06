import { NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';

/**
 * ── Seguimiento público del pedido (gateway) ────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`kind=track`). El id es un UUID no
 * adivinable y la respuesta ya viene recortada (sin teléfono ni datos de pago).
 *
 * Si el gateway falla se sirve la última copia buena de ESE pedido 5 min
 * (`x-track-source: stale`); sin copia, 503. Un 404 se respeta tal cual.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STALE_TTL_MS = 5 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 6000;

type TrackPayload = Record<string, unknown> & { success?: boolean };

const lastGood = new Map<string, { payload: TrackPayload; at: number }>();

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ orderId: string }> },
) {
  const { orderId } = await ctx.params;
  if (!orderId) {
    return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
  }

  const query = new URLSearchParams({ kind: 'track', orderId });
  const result = await callInternalReadDetailed(`reads?${query.toString()}`, GATEWAY_TIMEOUT_MS);

  if (result?.status === 404) {
    lastGood.delete(orderId);
    return NextResponse.json({ error: 'Pedido no encontrado' }, { status: 404 });
  }

  if (
    result &&
    result.status >= 200 &&
    result.status < 300 &&
    result.body?.success === true &&
    result.body.order
  ) {
    lastGood.set(orderId, { payload: result.body as TrackPayload, at: Date.now() });
    return NextResponse.json(result.body, {
      headers: { 'cache-control': 'no-store', 'x-track-source': 'gateway' },
    });
  }

  const stale = lastGood.get(orderId);
  if (stale && Date.now() - stale.at < STALE_TTL_MS) {
    return NextResponse.json(stale.payload, {
      headers: { 'cache-control': 'no-store', 'x-track-source': 'stale' },
    });
  }

  return NextResponse.json(
    { error: 'No se pudo cargar el pedido' },
    { status: 503, headers: { 'cache-control': 'no-store', 'x-track-source': 'unavailable' } },
  );
}

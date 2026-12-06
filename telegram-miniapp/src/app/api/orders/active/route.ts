import { NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';
import { getAuthenticatedUser } from '@/lib/serverAuth';

/**
 * ── Pedidos activos del Rabbitter (gateway) ─────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`kind=orders-active`). La app verifica el
 * Bearer y reenvía su `userId`; el admin solo devuelve pedidos de ese usuario.
 *
 * Es solo lectura: no cobra, no descuenta Bunz ni mueve estados. Si el gateway
 * falla se sirve la última copia buena del MISMO Rabbitter 5 min
 * (`x-orders-source: stale`); sin copia, 503 con el mismo mensaje de antes.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const STALE_TTL_MS = 5 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 6000;

type OrdersPayload = Record<string, unknown> & { success?: boolean; orders?: unknown[] };

const lastGood = new Map<string, { payload: OrdersPayload; at: number }>();

export async function GET(req: Request) {
  const caller = await getAuthenticatedUser(req);
  if (!caller) {
    return NextResponse.json({ success: false, error: 'No autenticado' }, { status: 401 });
  }
  const userId = caller.id;

  const result = await callInternalReadDetailed(
    'reads?kind=orders-active',
    GATEWAY_TIMEOUT_MS,
    userId,
  );

  if (
    result &&
    result.status >= 200 &&
    result.status < 300 &&
    result.body?.success === true &&
    Array.isArray(result.body.orders)
  ) {
    lastGood.set(userId, { payload: result.body as OrdersPayload, at: Date.now() });
    return NextResponse.json(result.body, {
      headers: { 'cache-control': 'no-store', 'x-orders-source': 'gateway' },
    });
  }

  const stale = lastGood.get(userId);
  if (stale && Date.now() - stale.at < STALE_TTL_MS) {
    return NextResponse.json(stale.payload, {
      headers: { 'cache-control': 'no-store', 'x-orders-source': 'stale' },
    });
  }

  return NextResponse.json(
    { success: false, error: 'No se pudo leer el seguimiento' },
    { status: 503, headers: { 'cache-control': 'no-store', 'x-orders-source': 'unavailable' } },
  );
}

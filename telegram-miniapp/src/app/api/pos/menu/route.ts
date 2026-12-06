import { NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';

/**
 * ── Carta por mesa (gateway) ────────────────────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`kind=pos-menu`) y es pública por mesa.
 * Si el gateway falla se sirve la última copia buena 10 min
 * (`x-pos-menu-source: stale`); sin copia, 503.
 */

export const dynamic = 'force-dynamic';

const STALE_TTL_MS = 10 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 6000;

type PosMenuPayload = Record<string, unknown> & { success?: boolean };

const lastGood = new Map<string, { payload: PosMenuPayload; at: number }>();

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tableId = searchParams.get('tableId');

  if (!tableId) {
    return NextResponse.json({ success: false, error: 'tableId is required' }, { status: 400 });
  }

  const query = new URLSearchParams({ kind: 'pos-menu', tableId });
  const result = await callInternalReadDetailed(`reads?${query.toString()}`, GATEWAY_TIMEOUT_MS);

  if (result?.status === 404) {
    lastGood.delete(tableId);
    return NextResponse.json({ success: false, error: 'Mesa no encontrada' }, { status: 404 });
  }

  if (
    result &&
    result.status >= 200 &&
    result.status < 300 &&
    result.body?.success === true &&
    Array.isArray(result.body.items)
  ) {
    lastGood.set(tableId, { payload: result.body as PosMenuPayload, at: Date.now() });
    return NextResponse.json(result.body, {
      headers: { 'cache-control': 'private, no-store', 'x-pos-menu-source': 'gateway' },
    });
  }

  const stale = lastGood.get(tableId);
  if (stale && Date.now() - stale.at < STALE_TTL_MS) {
    return NextResponse.json(stale.payload, {
      headers: {
        'cache-control': 'private, max-age=15, stale-while-revalidate=300',
        'x-pos-menu-source': 'stale',
      },
    });
  }

  return NextResponse.json(
    { success: false, error: 'Carta no disponible en este momento.' },
    { status: 503, headers: { 'cache-control': 'no-store', 'x-pos-menu-source': 'unavailable' } },
  );
}

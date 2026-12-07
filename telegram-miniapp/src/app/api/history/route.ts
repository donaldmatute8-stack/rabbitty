import { NextRequest, NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';
import { getAuthenticatedUser } from '@/lib/serverAuth';

/**
 * ── Historial del Rabbitter (gateway) ───────────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`kind=history`). La app verifica el Bearer
 * y reenvía su `userId`; el admin solo devuelve movimientos de ese usuario.
 *
 * Es solo lectura del ledger Bunz + pagos fiat: no escribe ni recalcula saldos.
 * Si el gateway falla se sirve la última copia buena del MISMO Rabbitter 5 min
 * (`x-history-source: stale`); sin copia, 503. Un historial vacío es válido.
 */
export const runtime = 'nodejs';

const STALE_TTL_MS = 5 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 8000;

type HistoryPayload = Record<string, unknown> & { success?: boolean; history?: unknown[] };

const lastGood = new Map<string, { payload: HistoryPayload; at: number }>();

export async function GET(req: NextRequest) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const result = await callInternalReadDetailed(
      'reads?kind=history',
      GATEWAY_TIMEOUT_MS,
      caller.id,
    );

    if (
      result &&
      result.status >= 200 &&
      result.status < 300 &&
      result.body?.success === true &&
      Array.isArray(result.body.history)
    ) {
      lastGood.set(caller.id, { payload: result.body as HistoryPayload, at: Date.now() });
      return NextResponse.json(result.body, {
        headers: { 'cache-control': 'no-store', 'x-history-source': 'gateway' },
      });
    }

    const stale = lastGood.get(caller.id);
    if (stale && Date.now() - stale.at < STALE_TTL_MS) {
      return NextResponse.json(stale.payload, {
        headers: { 'cache-control': 'no-store', 'x-history-source': 'stale' },
      });
    }

    return NextResponse.json(
      { error: 'No se pudo cargar el historial' },
      { status: 503, headers: { 'cache-control': 'no-store', 'x-history-source': 'unavailable' } },
    );
  } catch (error) {
    console.error('[GET_HISTORY]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

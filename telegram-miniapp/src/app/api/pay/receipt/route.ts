import { NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';
import { getAuthenticatedUser } from '@/lib/serverAuth';

/**
 * ── Comprobante / estado de una cuenta (gateway) ────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`kind=pay-receipt`). Solo el cliente de la
 * orden puede verla; el 403 y el 404 se respetan tal cual.
 *
 * Si el gateway falla se sirve la última copia buena del MISMO usuario 2 min
 * (`x-receipt-source: stale`); sin copia, 503. Solo lectura: no cobra.
 */
export const runtime = 'nodejs';

const STALE_TTL_MS = 2 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 6000;

type ReceiptPayload = Record<string, unknown> & { ok?: boolean };

const lastGood = new Map<string, { payload: ReceiptPayload; at: number }>();

export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req).catch(() => null);
    if (!caller) {
      return NextResponse.json({ ok: false, error: 'Inicia sesión' }, { status: 401 });
    }

    const orderId = new URL(req.url).searchParams.get('orderId') || '';
    if (!orderId) {
      return NextResponse.json({ ok: false, error: 'orderId requerido' }, { status: 400 });
    }

    const key = `${caller.id}|${orderId}`;
    const query = new URLSearchParams({ kind: 'pay-receipt', orderId });

    const result = await callInternalReadDetailed(
      `reads?${query.toString()}`,
      GATEWAY_TIMEOUT_MS,
      caller.id,
    );

    if (result?.status === 404) {
      lastGood.delete(key);
      return NextResponse.json({ ok: false, error: 'Orden no encontrada' }, { status: 404 });
    }
    if (result?.status === 403) {
      lastGood.delete(key);
      return NextResponse.json({ ok: false, error: 'Esta cuenta no es tuya' }, { status: 403 });
    }

    if (result && result.status >= 200 && result.status < 300 && result.body?.ok === true) {
      lastGood.set(key, { payload: result.body as ReceiptPayload, at: Date.now() });
      return NextResponse.json(result.body, {
        headers: { 'cache-control': 'no-store', 'x-receipt-source': 'gateway' },
      });
    }

    const stale = lastGood.get(key);
    if (stale && Date.now() - stale.at < STALE_TTL_MS) {
      return NextResponse.json(stale.payload, {
        headers: { 'cache-control': 'no-store', 'x-receipt-source': 'stale' },
      });
    }

    return NextResponse.json(
      { ok: false, error: 'No se pudo leer la cuenta' },
      { status: 503, headers: { 'cache-control': 'no-store', 'x-receipt-source': 'unavailable' } },
    );
  } catch (err: unknown) {
    console.error('[PAY_RECEIPT]', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { ok: false, error: 'No se pudo leer la cuenta' },
      { status: 500 },
    );
  }
}

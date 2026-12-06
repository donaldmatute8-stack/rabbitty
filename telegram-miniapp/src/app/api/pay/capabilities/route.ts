import { NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';

/**
 * ── Capacidades de pago (gateway) ───────────────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`kind=pay-capabilities`) y solo lee
 * estado. Si el gateway falla se sirve la última copia buena 10 min
 * (`x-pay-caps-source: stale`); sin copia, 503.
 *
 * El consumidor (OrderCartSheet) deja la tarjeta oculta mientras no tenga
 * capacidades, así que un 503 es fail-closed y nunca ofrece un riel que el
 * checkout rechazaría. El checkout sigue recalculando todo: esto no cobra.
 */

export const dynamic = 'force-dynamic';

const STALE_TTL_MS = 10 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 6000;

type CapsPayload = Record<string, unknown> & { success?: boolean };

const lastGood = new Map<string, { payload: CapsPayload; at: number }>();

export async function GET(req: Request) {
  const businessId = new URL(req.url).searchParams.get('businessId')?.trim() || null;
  const key = businessId ?? '∅';

  const query = new URLSearchParams({ kind: 'pay-capabilities' });
  if (businessId) query.set('businessId', businessId);

  const result = await callInternalReadDetailed(`reads?${query.toString()}`, GATEWAY_TIMEOUT_MS);

  if (result && result.status >= 200 && result.status < 300 && result.body?.success === true) {
    lastGood.set(key, { payload: result.body as CapsPayload, at: Date.now() });
    return NextResponse.json(result.body, {
      headers: { 'cache-control': 'no-store', 'x-pay-caps-source': 'gateway' },
    });
  }

  const stale = lastGood.get(key);
  if (stale && Date.now() - stale.at < STALE_TTL_MS) {
    return NextResponse.json(stale.payload, {
      headers: { 'cache-control': 'no-store', 'x-pay-caps-source': 'stale' },
    });
  }

  return NextResponse.json(
    { success: false, error: 'No pudimos verificar los métodos de pago.' },
    { status: 503, headers: { 'cache-control': 'no-store', 'x-pay-caps-source': 'unavailable' } },
  );
}

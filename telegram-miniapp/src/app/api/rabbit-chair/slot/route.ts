import { NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';
import { getAuthenticatedUser } from '@/lib/serverAuth';

/**
 * ── Pase del Rabbitter en La Silla (gateway) ────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`kind=rabbit-chair-slot`). La app verifica
 * el Bearer y reenvía su `userId` por el canal interno; la consulta queda
 * acotada a ese Rabbitter.
 *
 * Si el gateway falla se sirve la última copia buena del MISMO usuario 5 min
 * (`x-slot-source: stale`); sin copia, 503. El polling del pago reintenta.
 */

export const dynamic = 'force-dynamic';

const STALE_TTL_MS = 5 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 6000;

type SlotPayload = Record<string, unknown> & { slot?: unknown };

const lastGood = new Map<string, { payload: SlotPayload; at: number }>();

export async function GET(req: Request) {
  const caller = await getAuthenticatedUser(req);
  if (!caller?.id) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });

  const activationId = String(new URL(req.url).searchParams.get('activationId') || '').trim();
  if (!activationId) {
    return NextResponse.json({ error: 'activationId requerido' }, { status: 400 });
  }

  const key = `${caller.id}|${activationId}`;
  const query = new URLSearchParams({ kind: 'rabbit-chair-slot', activationId });

  const result = await callInternalReadDetailed(
    `reads?${query.toString()}`,
    GATEWAY_TIMEOUT_MS,
    caller.id,
  );

  if (
    result &&
    result.status >= 200 &&
    result.status < 300 &&
    result.body &&
    'slot' in result.body
  ) {
    lastGood.set(key, { payload: result.body as SlotPayload, at: Date.now() });
    return NextResponse.json(result.body, {
      headers: { 'cache-control': 'no-store', 'x-slot-source': 'gateway' },
    });
  }

  const stale = lastGood.get(key);
  if (stale && Date.now() - stale.at < STALE_TTL_MS) {
    return NextResponse.json(stale.payload, {
      headers: { 'cache-control': 'no-store', 'x-slot-source': 'stale' },
    });
  }

  return NextResponse.json(
    { error: 'No se pudo cargar tu lugar.' },
    { status: 503, headers: { 'cache-control': 'no-store', 'x-slot-source': 'unavailable' } },
  );
}

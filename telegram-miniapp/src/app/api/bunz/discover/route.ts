import { NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';
import { getAuthenticatedUser } from '@/lib/serverAuth';

/**
 * ── Descubrimiento Bunz (gateway) ───────────────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`kind=bunz`). La app verifica el Bearer
 * del Rabbitter y reenvía su `userId` por el canal interno; el saldo y los
 * canjes se calculan del lado del servidor.
 *
 * Si el gateway falla se sirve la última copia buena del MISMO Rabbitter por
 * 5 min (`x-bunz-source: stale`); sin copia, 503. Nunca se mezcla la copia de
 * un usuario con la de otro.
 */

export const dynamic = 'force-dynamic';

const STALE_TTL_MS = 5 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 8000;

type BunzPayload = Record<string, unknown> & { success?: boolean };

const lastGood = new Map<string, { payload: BunzPayload; at: number }>();

export async function GET(req: Request) {
  const url = new URL(req.url);
  const lat = url.searchParams.get('lat') ?? '';
  const lng = url.searchParams.get('lng') ?? '';
  const q = url.searchParams.get('q') ?? '';

  const caller = await getAuthenticatedUser(req).catch(() => null);
  const userId = caller?.id ?? null;

  const cacheKey = `${userId ?? 'anon'}|${lat}|${lng}|${q}`;

  const query = new URLSearchParams({ kind: 'bunz' });
  if (lat) query.set('lat', lat);
  if (lng) query.set('lng', lng);
  if (q) query.set('q', q);

  const result = await callInternalReadDetailed(
    `reads?${query.toString()}`,
    GATEWAY_TIMEOUT_MS,
    userId,
  );

  if (
    result &&
    result.status >= 200 &&
    result.status < 300 &&
    result.body?.success === true &&
    Array.isArray(result.body.businesses)
  ) {
    lastGood.set(cacheKey, { payload: result.body as BunzPayload, at: Date.now() });
    return NextResponse.json(result.body, {
      headers: { 'cache-control': 'private, no-store', 'x-bunz-source': 'gateway' },
    });
  }

  const stale = lastGood.get(cacheKey);
  if (stale && Date.now() - stale.at < STALE_TTL_MS) {
    return NextResponse.json(stale.payload, {
      headers: {
        'cache-control': 'private, max-age=15, stale-while-revalidate=300',
        'x-bunz-source': 'stale',
      },
    });
  }

  return NextResponse.json(
    { success: false, error: 'No pudimos cargar Bunz ahora.' },
    { status: 503, headers: { 'cache-control': 'no-store', 'x-bunz-source': 'unavailable' } },
  );
}

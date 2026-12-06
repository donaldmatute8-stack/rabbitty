import { NextResponse } from 'next/server';
import { callInternalReadDetailed } from '@/lib/internalPay';

/**
 * ── Detalle de negocio (gateway) ────────────────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`GET /api/internal/reads?kind=business`).
 * La app ya NO consulta la base aquí. Si el gateway falla se sirve la última
 * copia buena por 10 min (`x-business-source: stale`); sin copia, 503. Un 404
 * del API se respeta tal cual: no se sirve una copia vieja de algo que ya no
 * existe.
 */

export const dynamic = 'force-dynamic';

const STALE_TTL_MS = 10 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 8000;

type BusinessPayload = Record<string, unknown> & { success?: boolean };

// Última lectura buena por instancia (best-effort; Vercel puede reutilizarla).
const lastGood = new Map<string, { payload: BusinessPayload; at: number }>();

function cacheKey(id: string, search: URLSearchParams): string {
  const extra = ['branchId', 'table', 'lat', 'lng']
    .map((key) => {
      const value = search.get(key);
      return value ? `${key}=${value}` : null;
    })
    .filter(Boolean)
    .join('&');
  return extra ? `${id}?${extra}` : id;
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const search = new URL(req.url).searchParams;
  const key = cacheKey(id, search);

  const query = new URLSearchParams({ kind: 'business', id });
  for (const name of ['branchId', 'table', 'lat', 'lng']) {
    const value = search.get(name);
    if (value) query.set(name, value);
  }

  const result = await callInternalReadDetailed(`reads?${query.toString()}`, GATEWAY_TIMEOUT_MS);

  if (result?.status === 404) {
    lastGood.delete(key);
    return NextResponse.json({ error: 'Business not found' }, { status: 404 });
  }

  if (result && result.status >= 200 && result.status < 300 && result.body?.success === true) {
    lastGood.set(key, { payload: result.body as BusinessPayload, at: Date.now() });
    return NextResponse.json(result.body, {
      headers: { 'cache-control': 'private, no-store', 'x-business-source': 'gateway' },
    });
  }

  const stale = lastGood.get(key);
  if (stale && Date.now() - stale.at < STALE_TTL_MS) {
    return NextResponse.json(stale.payload, {
      headers: {
        'cache-control': 'private, max-age=15, stale-while-revalidate=300',
        'x-business-source': 'stale',
      },
    });
  }

  return NextResponse.json(
    { error: 'Negocio no disponible en este momento.' },
    { status: 503, headers: { 'cache-control': 'no-store', 'x-business-source': 'unavailable' } },
  );
}

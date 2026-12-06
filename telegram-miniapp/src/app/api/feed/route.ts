import { NextResponse } from 'next/server';
import { callInternalRead } from '@/lib/internalPay';

/**
 * ── Feed (gateway) ─────────────────────────────────────────────────────────
 *
 * Fase 1: la lectura vive en el API (`/api/internal/reads`). La app ya NO
 * consulta la base aquí. Si el gateway falla, se sirve la última copia buena
 * por unos minutos (stale) y, si no hay, se responde 503: nunca se inventa un
 * catálogo vacío.
 */

export const dynamic = 'force-dynamic';

const FEED_CACHE_HEADERS = {
  'cache-control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=300',
} as const;

const STALE_TTL_MS = 10 * 60 * 1000;

type FeedPayload = { success: true; data: unknown[] };

// Última lectura buena por instancia (best-effort; Vercel puede reutilizarla).
let lastGood: { payload: FeedPayload; at: number } | null = null;

export async function GET() {
  const gateway = (await callInternalRead('reads')) as
    | { success?: boolean; data?: unknown }
    | null;

  if (gateway && gateway.success === true && Array.isArray(gateway.data) && gateway.data.length > 0) {
    lastGood = { payload: gateway as FeedPayload, at: Date.now() };
    return NextResponse.json(gateway, {
      headers: { ...FEED_CACHE_HEADERS, 'x-feed-source': 'gateway' },
    });
  }

  // Gateway caído o vacío: última copia buena, marcada como stale.
  if (lastGood && Date.now() - lastGood.at < STALE_TTL_MS) {
    return NextResponse.json(lastGood.payload, {
      headers: {
        'cache-control': 'public, max-age=15, s-maxage=30, stale-while-revalidate=300',
        'x-feed-source': 'stale',
      },
    });
  }

  return NextResponse.json(
    { error: 'Catálogo no disponible en este momento.' },
    { status: 503, headers: { 'cache-control': 'no-store', 'x-feed-source': 'unavailable' } },
  );
}

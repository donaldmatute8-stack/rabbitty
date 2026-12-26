import { NextRequest, NextResponse } from 'next/server';
import { generateBunzyGuestReply } from '@/lib/bunzy';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * ── Bunzy público (landing / soporte) ────────────────────────────────────────
 *
 * Misma identidad canónica, FAQs y RAG que la app y WhatsApp, en modo visitante:
 * sin datos de cuenta, sin acciones in-app y con CTA a descargar app / afiliar
 * negocio / soporte. Lo consume `www.rabbitty.me/api/support/bunzy` vía proxy
 * para que la landing no mantenga una base de conocimiento paralela.
 */
function clientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown'
  );
}

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req);
    const limit = await checkRateLimit(`bunzy_public:${ip}`, 12, 60);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          success: false,
          reply: '⚠️ Demasiadas consultas seguidas. Espera un momento y vuelve a preguntarle a Bunzy.',
          error: 'rate_limited',
        },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds ?? 60) } },
      );
    }

    const body = (await req.json().catch(() => null)) as
      | { message?: unknown; query?: unknown }
      | null;
    const content = String(body?.message ?? body?.query ?? '').trim();
    if (!content) {
      return NextResponse.json({ success: false, error: 'Pregunta requerida' }, { status: 400 });
    }
    if (content.length > 500) {
      return NextResponse.json(
        {
          success: false,
          reply: 'Tu consulta es muy extensa. Escribe una pregunta más corta o escríbenos a support@rabbitty.me.',
          error: 'too_long',
        },
        { status: 400 },
      );
    }

    const reply = await generateBunzyGuestReply({ content, channel: 'landing' });
    return NextResponse.json(
      { success: true, reply: reply.content, source: 'bunzy_canonical' },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch (error) {
    console.error('[BUNZY_PUBLIC]', error);
    return NextResponse.json(
      { success: false, error: 'Error al procesar la solicitud' },
      { status: 500 },
    );
  }
}

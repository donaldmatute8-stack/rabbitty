import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * ── Link corto con tracking para WhatsApp de Bunzy ──────────────────────────
 *
 * Ejemplo: https://www.rabbitty.me/wa?src=landing_negocios&utm_campaign=alta
 *  · Registra el clic en `qr_telemetry_events` (misma tabla que usa
 *    /api/telemetry/qr y lee /api/admin/ecosystem-metrics).
 *  · Redirige a wa.me con mensaje prellenado que incluye [ref:...] para que
 *    Bunzy/el webhook sepan el origen del lead.
 */
function cleanToken(value: string | null, fallback = ''): string {
  const clean = (value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 48);
  return clean || fallback;
}

function deviceType(ua: string): string {
  const s = ua.toLowerCase();
  if (/ipad|tablet/.test(s)) return 'tablet';
  if (/iphone|android|mobile/.test(s)) return 'mobile';
  return 'desktop';
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const number = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');
  if (!number) {
    return NextResponse.redirect(new URL('/support', url), 302);
  }

  const src = cleanToken(
    url.searchParams.get('src') || url.searchParams.get('utm_source'),
    'general',
  );
  const affiliate = cleanToken(url.searchParams.get('ref') || url.searchParams.get('affiliate'));
  const campaign = cleanToken(url.searchParams.get('utm_campaign'));
  const medium = cleanToken(url.searchParams.get('utm_medium'), 'direct');
  const content = cleanToken(url.searchParams.get('utm_content'));
  const refTag = affiliate ? `affiliate_${affiliate}` : `wa_${src}`;
  const campaignRef = `wa:${src}${campaign ? `:${campaign}` : ''}${medium ? `:${medium}` : ''}${content ? `:${content}` : ''}`;

  if (sql) {
    try {
      const ua = (req.headers.get('user-agent') || '').slice(0, 500);
      const ip =
        req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        req.headers.get('x-real-ip') ||
        'unknown';
      const referrer = (req.headers.get('referer') || '').slice(0, 500);
      await sql`
        CREATE TABLE IF NOT EXISTS qr_telemetry_events (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          campaign_ref TEXT NOT NULL,
          device_type TEXT NOT NULL,
          user_agent TEXT,
          ip_address TEXT,
          referrer TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
        );
      `;
      await sql`
        INSERT INTO qr_telemetry_events (
          campaign_ref, device_type, user_agent, ip_address, referrer
        ) VALUES (
          ${campaignRef}, ${deviceType(ua)}, ${ua}, ${ip}, ${referrer}
        )
      `;
    } catch (err) {
      console.error('[WA TRACK] no se pudo registrar clic:', err instanceof Error ? err.message : err);
    }
  }

  const text = `Hola Bunzy 🐰 Vengo de ${src === 'general' ? 'Rabbitty' : src} y quiero información. [ref:${refTag}]`;
  const waUrl = `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
  return NextResponse.redirect(waUrl, 302);
}

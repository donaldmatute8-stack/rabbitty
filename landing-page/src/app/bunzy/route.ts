import { NextRequest, NextResponse } from 'next/server';
import { cleanToken, logWaClick } from '@/lib/waTracking';

export const dynamic = 'force-dynamic';

/**
 * Link general de Bunzy para el perfil de WhatsApp Business (sitio web).
 * Registra el clic y manda al destino de Rabbitty con UTM.
 *   /bunzy                 → www.rabbitty.me (landing)
 *   /bunzy?dest=app        → app.rabbitty.me
 *   /bunzy?dest=download   → /download
 *   /bunzy?dest=negocios   → /negocios
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const dest = cleanToken(url.searchParams.get('dest'), 'landing');
  const campaign = cleanToken(url.searchParams.get('utm_campaign'), 'bunzy');
  const content = cleanToken(url.searchParams.get('utm_content'), 'profile_link');
  await logWaClick(req, `wa:bunzy_profile:${campaign}:profile:${dest}:${content}`);

  const params = new URLSearchParams({
    utm_source: 'whatsapp',
    utm_medium: 'profile',
    utm_campaign: campaign,
    utm_content: content,
  });
  const target =
    dest === 'app'
      ? `https://app.rabbitty.me/?${params.toString()}`
      : dest === 'download'
        ? `https://www.rabbitty.me/download?${params.toString()}`
        : dest === 'negocios'
          ? `https://www.rabbitty.me/negocios?${params.toString()}`
          : `https://www.rabbitty.me/?${params.toString()}`;
  return NextResponse.redirect(target, 302);
}

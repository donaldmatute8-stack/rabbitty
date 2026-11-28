import { NextRequest, NextResponse } from 'next/server';

/**
 * Enlace corto para redes sociales: https://rabbitty.me/app
 *
 * - iPhone/iPad  -> NEXT_PUBLIC_IOS_APP_URL (App Store)
 * - Resto        -> /download (landing de descarga con QR/instrucciones)
 *
 * Conserva ?ref= y ?bunz= para atribución de afiliados.
 */
export function GET(req: NextRequest) {
  const ua = req.headers.get('user-agent') || '';
  const isIOS = /iPad|iPhone|iPod/i.test(ua);
  const configured = process.env.NEXT_PUBLIC_IOS_APP_URL || '';
  const iosUrl =
    configured && !configured.includes('testflight.apple.com')
      ? configured
      : 'https://apps.apple.com/mx/app/rabbitty/id6823055031';

  if (isIOS && iosUrl) {
    return NextResponse.redirect(iosUrl, 302);
  }

  const target = new URL('/download', req.url);
  req.nextUrl.searchParams.forEach((v, k) => target.searchParams.set(k, v));
  return NextResponse.redirect(target, 302);
}

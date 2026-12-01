import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { webSessions } from '@/db/schema';
import { rateLimit, getClientIp } from '@/lib/otp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Inspección de un QR de acceso ANTES de autorizarlo.
 *
 * Devuelve el origen/audiencia guardados por el servidor que generó el QR.
 * El teléfono muestra ese valor, no el `origin` del query string (falsificable).
 * No devuelve identidad ni consume la sesión.
 */
export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limited = await rateLimit(`qr_inspect_ip:${ip}`, 30, 15 * 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Demasiadas solicitudes. Intenta de nuevo en unos minutos.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } },
    );
  }

  const token = new URL(req.url).searchParams.get('token')?.trim() || '';
  if (!token || token.length > 200) {
    return NextResponse.json({ error: 'Token inválido' }, { status: 400 });
  }

  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const session =
    (await db.query.webSessions.findFirst({ where: eq(webSessions.jwtToken, hash) })) ||
    (await db.query.webSessions.findFirst({ where: eq(webSessions.jwtToken, `qrlogin_${token}`) }));

  if (!session) return NextResponse.json({ error: 'QR inválido' }, { status: 404 });
  if (session.expiresAt < new Date()) {
    return NextResponse.json({ error: 'QR expirado' }, { status: 410 });
  }

  return NextResponse.json(
    {
      success: true,
      origin: session.origin,
      audience: session.audience,
      expiresAt: session.expiresAt,
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}

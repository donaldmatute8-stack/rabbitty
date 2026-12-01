import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { webSessions } from '@/db/schema';
import { rateLimit, getClientIp } from '@/lib/otp';
import {
  hashPairingCode,
  normalizePairingCode,
  pairingCodeSecret,
} from '@rabbitty/api/services/pairingCode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Inspección de un acceso ANTES de autorizarlo (QR o código corto).
 *
 * Devuelve el origen/audiencia guardados por el servidor que generó el acceso.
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

  const params = new URL(req.url).searchParams;
  const token = params.get('token')?.trim() || '';
  const code = normalizePairingCode(params.get('code') || '');

  if (!token && !code) {
    return NextResponse.json({ error: 'Token inválido' }, { status: 400 });
  }
  if (token.length > 200) {
    return NextResponse.json({ error: 'Token inválido' }, { status: 400 });
  }

  let session:
    | { origin: string | null; audience: string | null; expiresAt: Date }
    | undefined;

  if (token) {
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    session =
      (await db.query.webSessions.findFirst({ where: eq(webSessions.jwtToken, hash) })) ||
      (await db.query.webSessions.findFirst({ where: eq(webSessions.jwtToken, `qrlogin_${token}`) }));
  } else {
    if (code.length !== 6) {
      return NextResponse.json({ error: 'El código debe tener 6 dígitos' }, { status: 400 });
    }
    const secret = pairingCodeSecret();
    if (!secret) {
      return NextResponse.json(
        { error: 'El acceso por código no está configurado.' },
        { status: 503 },
      );
    }
    session = await db.query.webSessions.findFirst({
      where: and(
        eq(webSessions.pairingCodeHash, hashPairingCode(code, secret)),
        eq(webSessions.audience, 'admin'),
        isNull(webSessions.userId),
        gt(webSessions.expiresAt, new Date()),
      ),
    });
  }

  if (!session) return NextResponse.json({ error: 'QR o código inválido' }, { status: 404 });
  if (session.expiresAt < new Date()) {
    return NextResponse.json({ error: 'El acceso expiró' }, { status: 410 });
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

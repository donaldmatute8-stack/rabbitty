import { NextResponse } from 'next/server';
import { db } from '@/db';
import { webSessions, ownedBusinesses, users } from '@/db/schema';
import { eq, and, isNull, gt } from 'drizzle-orm';
import crypto from 'crypto';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { rateLimit } from '@/lib/otp';
import {
  hashPairingCode,
  normalizePairingCode,
  pairingCodeSecret,
} from '@rabbitty/api/services/pairingCode';

/** 6 dígitos = 1e6 combinaciones: el límite por usuario es la defensa real. */
const PAIRING_ATTEMPTS = 8;
const PAIRING_WINDOW_MS = 10 * 60 * 1000;

export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await req.json();
    const qrToken = typeof body.qrToken === 'string' ? body.qrToken.trim() : '';
    const pairingCode = normalizePairingCode(typeof body.code === 'string' ? body.code : '');
    const { origin } = body;

    const userId = caller.id;

    if (!qrToken && !pairingCode) {
      return NextResponse.json({ error: 'Parámetros faltantes' }, { status: 400 });
    }

    // NOTA DE SEGURIDAD: el "reconocimiento óptico" del QR Neón (RabbittyCode) es
    // decorativo — el patrón es un hash visual y NO transporta el token de sesión.
    // Vincular el escaneo a "la sesión pendiente más reciente" permitía un hijack
    // por carrera (cualquiera podía capturar la sesión de otro). Los únicos canales
    // seguros son el token real del QR o el código corto (HMAC), nunca "lo último".

    let session:
      | { id: string; origin: string | null; audience: string | null; expiresAt: Date; userId: string | null }
      | undefined;

    if (qrToken) {
      const tokenHash = crypto.createHash('sha256').update(qrToken).digest('hex');

      // Buscar la sesión válida por hash exacto o por token directo
      session = await db.query.webSessions.findFirst({
        where: eq(webSessions.jwtToken, tokenHash),
      });

      if (!session) {
        session = await db.query.webSessions.findFirst({
          where: eq(webSessions.jwtToken, `qrlogin_${qrToken}`),
        });
      }
    } else {
      if (pairingCode.length !== 6) {
        return NextResponse.json({ error: 'El código debe tener 6 dígitos' }, { status: 400 });
      }

      // Cada intento cuenta (aciertos y fallos) para que nadie barra el espacio
      // de 1e6 códigos desde una cuenta autenticada.
      const limited = await rateLimit(
        `qr_pair_user:${userId}`,
        PAIRING_ATTEMPTS,
        PAIRING_WINDOW_MS,
      );
      if (!limited.ok) {
        return NextResponse.json(
          { error: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.' },
          { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } },
        );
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
          eq(webSessions.pairingCodeHash, hashPairingCode(pairingCode, secret)),
          eq(webSessions.audience, 'admin'),
          isNull(webSessions.userId),
          gt(webSessions.expiresAt, new Date()),
        ),
      });
    }

    if (!session) {
      return NextResponse.json({ error: 'QR o código inválido' }, { status: 404 });
    }

    if (session.expiresAt < new Date()) {
      return NextResponse.json({ error: 'El acceso expiró' }, { status: 400 });
    }

    if (session.userId) {
      return NextResponse.json({ error: 'QR o código ya usado' }, { status: 400 });
    }

    // La audiencia guardada por el servidor manda; el body solo es fallback
    // para sesiones creadas antes de esta versión.
    const audience = session.audience || (origin === 'admin' ? 'admin' : null);
    if (audience === 'admin') {
      const [owner] = await db
        .select({ id: ownedBusinesses.id })
        .from(ownedBusinesses)
        .where(eq(ownedBusinesses.ownerId, userId))
        .limit(1);
      const [u] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (!owner && u?.role !== 'ADMIN' && u?.role !== 'AFFILIATE') {
        return NextResponse.json(
          { error: 'Tu cuenta no tiene acceso al panel de administración.' },
          { status: 403 },
        );
      }
    }

    // Vinculación ATÓMICA: solo reclama si la sesión sigue sin dueño
    // (doble escaneo / dos teléfonos: el segundo pierde, nunca roba la sesión).
    // Limpiar el hash deja el código inservible incluso si la fila sobrevive.
    const claimed = await db
      .update(webSessions)
      .set({ userId, pairingCodeHash: null })
      .where(and(eq(webSessions.id, session.id), isNull(webSessions.userId)))
      .returning({ id: webSessions.id });

    if (claimed.length === 0) {
      return NextResponse.json({ error: 'QR o código ya usado' }, { status: 400 });
    }

    return NextResponse.json({ success: true, origin: session.origin ?? null, audience });
  } catch (error) {
    console.error('QR Scan Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

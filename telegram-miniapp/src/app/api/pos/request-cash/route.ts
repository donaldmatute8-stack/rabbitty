import { NextResponse } from 'next/server';
import { callInternalCommand } from '@/lib/internalPay';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { checkRateLimit } from '@/lib/rateLimit';

export const runtime = 'nodejs';

/**
 * Fase C — "Pedir la cuenta" desde la mesa (app del Rabbitter).
 * Fase 1 de arquitectura: la escritura vive en el API (`/api/internal/commands`).
 *
 * Aquí se quedan las dos piezas del borde de la app: la sesión y el rate limit.
 * El comando es idempotente por estado: si la orden ya está cobrada o ya pidió
 * la cuenta, responde sin escribir. No cobra ni mueve Bunz.
 *
 * Si el canal interno no responde, 503: el cliente puede reintentar o pedirla
 * en mesa. Nunca se simula éxito.
 */
export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json(
        { success: false, error: 'Inicia sesión para pedir tu cuenta' },
        { status: 401 },
      );
    }

    const rate = await checkRateLimit(`request_cash:${caller.id}`, 6, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: `Espera ${rate.retryAfterSeconds}s` },
        { status: 429 },
      );
    }

    const body = await req.json().catch(() => ({}));
    const orderId = String(body?.orderId || '');
    if (!orderId) {
      return NextResponse.json({ success: false, error: 'orderId requerido' }, { status: 400 });
    }

    const result = await callInternalCommand({ kind: 'request-cash', orderId }, caller.id);

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'No se pudo pedir la cuenta' },
        { status: 503, headers: { 'cache-control': 'no-store' } },
      );
    }

    const payload = result.body ?? { success: false, error: 'No se pudo pedir la cuenta' };

    if (result.status >= 200 && result.status < 300) {
      return NextResponse.json(payload, {
        status: 200,
        headers: { 'cache-control': 'no-store' },
      });
    }
    if (result.status >= 400 && result.status < 500) {
      return NextResponse.json(payload, {
        status: result.status,
        headers: { 'cache-control': 'no-store' },
      });
    }

    // 5xx del admin: para el cliente es indisponibilidad, no un fallo suyo.
    return NextResponse.json(
      { success: false, error: 'No se pudo pedir la cuenta' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  } catch (err: unknown) {
    console.error('[REQUEST_CASH_ERROR]', err);
    return NextResponse.json(
      { success: false, error: 'No se pudo pedir la cuenta' },
      { status: 500 },
    );
  }
}

import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { checkRateLimit } from '@/lib/rateLimit';
import { createLiteCharge } from '@rabbitty/api/services/liteCharge';

/**
 * ── Cobro LITE con tarjeta (monto libre) ────────────────────────────────────
 *
 * El afiliado LITE genera un cobro sin POS ni menú. Devuelve un enlace firmado
 * para que el cliente pague desde su app. Requiere capacidad `rabbityPay` y
 * Stripe Connect; si falta, responde 409 con el motivo.
 */
export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    }

    const rate = await checkRateLimit(`lite_charge:${caller.id}`, 20, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: `Espera ${rate.retryAfterSeconds}s` },
        { status: 429 },
      );
    }

    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) {
      return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const result = await createLiteCharge({
      businessId: biz.id,
      amount: Number(body?.amount),
      description: typeof body?.description === 'string' ? body.description : null,
      idempotencyKey: typeof body?.idempotencyKey === 'string' ? body.idempotencyKey : null,
      appointmentId: typeof body?.appointmentId === 'string' ? body.appointmentId : null,
    });

    return NextResponse.json(result.body, {
      status: result.status,
      headers: { 'cache-control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[LITE_CHARGE]', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: 'No se pudo generar el cobro.' },
      { status: 500 },
    );
  }
}

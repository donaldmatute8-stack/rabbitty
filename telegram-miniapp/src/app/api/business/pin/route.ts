import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { checkRateLimit } from '@/lib/rateLimit';
import { hasBusinessPin, setBusinessPin } from '@rabbitty/api/services/businessPin';

/**
 * PIN de canjes del negocio.
 *
 * GET  → { enabled }
 * POST → configura o cambia el PIN (4–6 dígitos). Solo el dueño del negocio.
 */
export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    }
    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) {
      return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });
    }
    return NextResponse.json(
      { success: true, enabled: await hasBusinessPin(biz.id) },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[BUSINESS_PIN_GET]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudo leer el PIN.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    }
    const rate = await checkRateLimit(`business_pin:${caller.id}`, 10, 60);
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
    const pin = String(body?.pin ?? '').trim();
    const result = await setBusinessPin({ businessId: biz.id, pin, updatedBy: caller.id });
    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[BUSINESS_PIN_POST]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudo guardar el PIN.' }, { status: 500 });
  }
}

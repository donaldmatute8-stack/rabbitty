import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { getBusinessOrdersPayload } from '@rabbitty/api/services/businessOrders';

/**
 * Bandeja de pedidos del afiliado (lectura): app propia y agregadores.
 * La lectura vive en el API; aquí solo se resuelve sesión y negocio.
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

    const range = new URL(req.url).searchParams.get('range') === '7d' ? '7d' : 'today';
    const payload = await getBusinessOrdersPayload({ businessId: biz.id, range });

    return NextResponse.json(payload, {
      headers: { 'cache-control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[BUSINESS_ORDERS]', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: 'No se pudieron cargar los pedidos.' },
      { status: 500 },
    );
  }
}

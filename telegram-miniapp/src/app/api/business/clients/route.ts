import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { getBusinessClientsPayload } from '@rabbitty/api/services/businessClients';

/**
 * GET /api/business/clients — clientes del negocio (lectura, dueño/staff).
 * La consulta vive en `@rabbitty/api/services/businessClients` (frontera de
 * importación); aquí solo se resuelve sesión y negocio.
 */
export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ error: 'Inicia sesión.' }, { status: 401 });

    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ error: 'No encontramos tu negocio.' }, { status: 404 });

    const limit = Number(new URL(req.url).searchParams.get('limit') || 100);
    const payload = await getBusinessClientsPayload({ businessId: biz.id, limit });

    return NextResponse.json(payload, {
      headers: { 'cache-control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[BUSINESS_CLIENTS]', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'No se pudieron cargar los clientes.' }, { status: 500 });
  }
}

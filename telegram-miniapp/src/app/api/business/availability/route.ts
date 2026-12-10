import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { getServiceSlots } from '@rabbitty/api/services/appointments';

/** Slots disponibles para un servicio en una fecha. */
export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });

    const url = new URL(req.url);
    const serviceId = url.searchParams.get('serviceId') || '';
    const date = url.searchParams.get('date') || '';
    const staffId = url.searchParams.get('staffId');
    if (!serviceId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ success: false, error: 'Faltan servicio o fecha.' }, { status: 400 });
    }

    const result = await getServiceSlots({ businessId: biz.id, serviceId, date, staffId });
    if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    return NextResponse.json(
      { success: true, slots: result.slots.map((s) => ({ startsAt: s.startsAt, endsAt: s.endsAt })) },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[AVAILABILITY]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudo leer la disponibilidad.' }, { status: 500 });
  }
}

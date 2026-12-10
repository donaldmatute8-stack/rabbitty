import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { listAppointments } from '@rabbitty/api/services/appointments';

/** Agenda de citas del día. */
export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });

    const date = new URL(req.url).searchParams.get('date') || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ success: false, error: 'Fecha inválida.' }, { status: 400 });
    }
    const appointments = await listAppointments({ businessId: biz.id, date });
    return NextResponse.json(
      { success: true, date, appointments },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[AGENDA]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudo cargar la agenda.' }, { status: 500 });
  }
}

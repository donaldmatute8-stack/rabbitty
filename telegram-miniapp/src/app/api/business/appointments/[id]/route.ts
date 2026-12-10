import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { updateAppointmentStatus, type AppointmentStatus } from '@rabbitty/api/services/appointments';

const ALLOWED: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'];

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const status = String(body?.status ?? '').toUpperCase() as AppointmentStatus;
    if (!ALLOWED.includes(status)) {
      return NextResponse.json({ success: false, error: 'Estado inválido.' }, { status: 400 });
    }

    const { id } = await ctx.params;
    const row = await updateAppointmentStatus({ businessId: biz.id, id, status });
    if (!row) return NextResponse.json({ success: false, error: 'Cita no encontrada.' }, { status: 404 });

    if (status === 'CANCELLED' && row.customerId) {
      try {
        const { sendEcosystemNotification } = await import('@/lib/push/notify');
        await sendEcosystemNotification({
          userId: row.customerId,
          title: 'Tu cita fue cancelada',
          message: `La cita de ${row.customerName} fue cancelada. Puedes reservar otro horario.`,
          type: 'SYSTEM',
          route: '/',
          threadId: 'appointments',
        });
      } catch (notifyError) {
        console.warn('[APPOINTMENT_CANCEL_NOTIFY]', notifyError);
      }
    }

    return NextResponse.json({ success: true, appointment: row });
  } catch (error) {
    console.error('[APPOINTMENT_PATCH]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudo actualizar la cita.' }, { status: 500 });
  }
}

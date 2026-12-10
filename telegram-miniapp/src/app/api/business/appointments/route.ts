import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { checkRateLimit } from '@/lib/rateLimit';
import { createAppointment } from '@rabbitty/api/services/appointments';

/** Crear una cita desde el portal. */
export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    const rate = await checkRateLimit(`appt_create:${caller.id}`, 30, 60);
    if (!rate.allowed) return NextResponse.json({ success: false, error: `Espera ${rate.retryAfterSeconds}s` }, { status: 429 });
    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const startsAt = new Date(String(body?.startsAt ?? ''));
    if (Number.isNaN(startsAt.getTime())) {
      return NextResponse.json({ success: false, error: 'Fecha inválida.' }, { status: 400 });
    }

    const result = await createAppointment({
      businessId: biz.id,
      serviceId: String(body?.serviceId ?? ''),
      staffId: body?.staffId ? String(body.staffId) : null,
      customerId: body?.customerId ? String(body.customerId) : null,
      customerName: String(body?.customerName ?? ''),
      customerPhone: body?.customerPhone ? String(body.customerPhone) : null,
      customerEmail: body?.customerEmail ? String(body.customerEmail) : null,
      startsAt,
      notes: body?.notes ? String(body.notes) : null,
      idempotencyKey: body?.idempotencyKey ? String(body.idempotencyKey) : null,
      createdBy: caller.id,
    });
    if (!result.ok) return NextResponse.json({ success: false, code: result.code, error: result.error }, { status: 409 });
    return NextResponse.json(
      { success: true, appointmentId: result.appointmentId, startsAt: result.startsAt, endsAt: result.endsAt, idempotent: result.idempotent === true },
      { status: 201 },
    );
  } catch (error) {
    console.error('[APPOINTMENT_CREATE]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudo crear la cita.' }, { status: 500 });
  }
}

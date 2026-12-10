import { NextResponse } from 'next/server';
import { getPublicBusiness } from '@rabbitty/api/services/businessPublic';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { createAppointment } from '@rabbitty/api/services/appointments';

/** Un Rabbitter reserva una cita en un negocio con servicios. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Inicia sesión para reservar.' }, { status: 401 });
    }
    const rate = await checkRateLimit(`public_appt:${caller.id}`, 10, 60);
    if (!rate.allowed) {
      return NextResponse.json({ success: false, error: `Espera ${rate.retryAfterSeconds}s` }, { status: 429 });
    }

    const { id } = await ctx.params;
    const biz = await getPublicBusiness(id);
    if (!biz) {
      return NextResponse.json({ success: false, error: 'Negocio no disponible.' }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const startsAt = new Date(String(body?.startsAt ?? ''));
    if (Number.isNaN(startsAt.getTime())) {
      return NextResponse.json({ success: false, error: 'Fecha inválida.' }, { status: 400 });
    }

    const result = await createAppointment({
      businessId: biz.id,
      serviceId: String(body?.serviceId ?? ''),
      staffId: body?.staffId ? String(body.staffId) : null,
      customerId: caller.id,
      customerName: String(body?.customerName || caller.username || 'Rabbitter'),
      customerPhone: caller.phoneNumber ?? null,
      customerEmail: caller.email ?? null,
      startsAt,
      notes: body?.notes ? String(body.notes) : null,
      idempotencyKey: body?.idempotencyKey ? String(body.idempotencyKey) : null,
      createdBy: caller.id,
    });
    if (!result.ok) {
      return NextResponse.json({ success: false, code: result.code, error: result.error }, { status: 409 });
    }
    return NextResponse.json(
      { success: true, appointmentId: result.appointmentId, startsAt: result.startsAt, endsAt: result.endsAt },
      { status: 201 },
    );
  } catch (error) {
    console.error('[PUBLIC_APPOINTMENT]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudo reservar la cita.' }, { status: 500 });
  }
}

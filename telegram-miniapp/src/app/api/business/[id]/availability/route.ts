import { NextResponse } from 'next/server';
import { getPublicBusiness } from '@rabbitty/api/services/businessPublic';
import { getServiceSlots } from '@rabbitty/api/services/appointments';

/** Slots públicos para reservar una cita. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const biz = await getPublicBusiness(id);
    if (!biz) {
      return NextResponse.json({ success: false, error: 'Negocio no disponible.' }, { status: 404 });
    }

    const url = new URL(req.url);
    const serviceId = url.searchParams.get('serviceId') || '';
    const date = url.searchParams.get('date') || '';
    if (!serviceId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ success: false, error: 'Faltan servicio o fecha.' }, { status: 400 });
    }
    const result = await getServiceSlots({ businessId: biz.id, serviceId, date });
    if (!result.ok) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }
    return NextResponse.json(
      { success: true, slots: result.slots.map((s) => ({ startsAt: s.startsAt, endsAt: s.endsAt })) },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[PUBLIC_AVAILABILITY]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudo leer la disponibilidad.' }, { status: 500 });
  }
}

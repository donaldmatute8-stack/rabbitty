import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { updateService } from '@rabbitty/api/services/servicesCatalog';

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });

    const { id } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const service = await updateService(biz.id, id, {
      name: String(body?.name ?? ''),
      description: body?.description ?? null,
      durationMinutes: Number(body?.durationMinutes),
      bufferMinutes: Number(body?.bufferMinutes),
      price: Number(body?.price),
      depositCents: Number(body?.depositCents),
      isActive: body?.isActive !== false,
      sortOrder: Number(body?.sortOrder),
    });
    if (!service) return NextResponse.json({ success: false, error: 'Servicio no encontrado.' }, { status: 404 });
    return NextResponse.json({ success: true, service });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo actualizar el servicio.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

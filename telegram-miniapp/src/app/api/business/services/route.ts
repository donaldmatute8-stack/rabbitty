import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { checkRateLimit } from '@/lib/rateLimit';
import { createService, listServices } from '@rabbitty/api/services/servicesCatalog';

/** Catálogo de servicios del negocio (citas). */
export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });
    return NextResponse.json(
      { success: true, services: await listServices(biz.id) },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[SERVICES_LIST]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudieron cargar los servicios.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    const rate = await checkRateLimit(`services_write:${caller.id}`, 20, 60);
    if (!rate.allowed) return NextResponse.json({ success: false, error: `Espera ${rate.retryAfterSeconds}s` }, { status: 429 });
    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const service = await createService(biz.id, {
      name: String(body?.name ?? ''),
      description: body?.description ?? null,
      durationMinutes: Number(body?.durationMinutes),
      bufferMinutes: Number(body?.bufferMinutes),
      price: Number(body?.price),
      depositCents: Number(body?.depositCents),
      isActive: body?.isActive !== false,
      sortOrder: Number(body?.sortOrder),
    });
    return NextResponse.json({ success: true, service }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo crear el servicio.';
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

import { NextResponse } from 'next/server';
import { getPublicBusiness } from '@rabbitty/api/services/businessPublic';
import { listServices } from '@rabbitty/api/services/servicesCatalog';

/** Servicios públicos (activos) de un negocio aprobado, para reservar. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const biz = await getPublicBusiness(id);
    if (!biz) {
      return NextResponse.json({ success: false, error: 'Negocio no disponible.' }, { status: 404 });
    }
    const services = (await listServices(biz.id)).filter((s) => s.isActive);
    return NextResponse.json(
      {
        success: true,
        services: services.map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          durationMinutes: s.durationMinutes,
          price: Number(s.price),
          depositCents: s.depositCents,
        })),
      },
      { headers: { 'cache-control': 'public, max-age=30' } },
    );
  } catch (error) {
    console.error('[PUBLIC_SERVICES]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudieron cargar los servicios.' }, { status: 500 });
  }
}

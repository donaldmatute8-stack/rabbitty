import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  assertBranchOwnership,
  connectMarketplace,
  disconnectMarketplace,
  getMarketplaceOverview,
  publishMarketplaceMenu,
  setMarketplaceOnline,
  MarketplaceError,
} from '@rabbitty/api/services/marketplace';

/**
 * ── Marketplace del afiliado ────────────────────────────────────────────────
 *
 * Cierra el flujo para LITE: el negocio guarda su Store ID de Uber Eats, publica
 * su menú y abre la tienda sin pasar por el admin. La sucursal y el negocio se
 * resuelven en servidor; lo que manda el cliente es una propuesta.
 */

function fail(error: unknown) {
  if (error instanceof MarketplaceError) {
    return NextResponse.json(
      { success: false, code: error.code, error: error.message },
      { status: 400 },
    );
  }
  console.error('[BUSINESS_MARKETPLACE]', error instanceof Error ? error.message : error);
  return NextResponse.json(
    { success: false, error: 'No se pudo completar la operación.' },
    { status: 500 },
  );
}

export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });

    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });

    const branchId = new URL(req.url).searchParams.get('branchId');
    const overview = await getMarketplaceOverview({ businessId: biz.id, branchId });

    return NextResponse.json(overview, { headers: { 'cache-control': 'private, no-store' } });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });

    const rate = await checkRateLimit(`marketplace_write:${caller.id}`, 20, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: `Espera ${rate.retryAfterSeconds}s` },
        { status: 429 },
      );
    }

    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? '');
    const branchId = body?.branchId ? String(body.branchId) : null;

    if (action === 'connect') {
      const result = await connectMarketplace({
        businessId: biz.id,
        branchId,
        storeId: String(body?.storeId ?? ''),
        autoAccept: body?.autoAccept !== false,
        deliveryMode: body?.deliveryMode === 'BYOC' ? 'BYOC' : 'PLATFORM',
        menuSyncEnabled: body?.menuSyncEnabled !== false,
      });
      return NextResponse.json({ success: true, ...result });
    }

    if (action === 'disconnect') {
      const result = await disconnectMarketplace({
        businessId: biz.id,
        branchId: branchId ?? undefined,
        provider: 'UBER_EATS',
      });
      return NextResponse.json(result);
    }

    if (action === 'sync-menu') {
      const target = await assertBranchOwnership(biz.id, branchId);
      return NextResponse.json(await publishMarketplaceMenu({ branchId: target, businessId: biz.id }));
    }

    if (action === 'set-online') {
      const target = await assertBranchOwnership(biz.id, branchId);
      return NextResponse.json(
        await setMarketplaceOnline({ branchId: target, businessId: biz.id, online: body?.online !== false }),
      );
    }

    return NextResponse.json({ success: false, error: 'Acción no reconocida.' }, { status: 400 });
  } catch (error) {
    return fail(error);
  }
}

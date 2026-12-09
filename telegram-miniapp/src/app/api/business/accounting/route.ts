import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { getBusinessLedgerPayload } from '@rabbitty/api/services/businessLedger';

/**
 * ── Mini contabilidad del afiliado ──────────────────────────────────────────
 *
 * “Lo del día” sin POS: ventas por método, propinas, ticket promedio y canjes.
 * No confundir con `/api/business/ledger`, que devuelve los movimientos Bunz.
 */
export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    }

    const biz = await resolveBusinessForCaller(caller.id, caller.role);
    if (!biz) {
      return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });
    }

    const range = new URL(req.url).searchParams.get('range') === '7d' ? '7d' : 'today';
    const payload = await getBusinessLedgerPayload({
      business: {
        id: biz.id,
        name: biz.name,
        participationModel: biz.participationModel || 'POS',
      },
      range,
    });

    return NextResponse.json(payload, {
      headers: { 'cache-control': 'private, no-store' },
    });
  } catch (error) {
    console.error('[BUSINESS_ACCOUNTING]', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: 'No se pudo cargar la contabilidad.' },
      { status: 500 },
    );
  }
}

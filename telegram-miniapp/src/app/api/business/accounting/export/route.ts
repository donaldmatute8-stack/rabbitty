import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';
import { getBusinessLedgerPayload } from '@rabbitty/api/services/businessLedger';

/**
 * Corte en CSV: los movimientos del periodo para contabilidad o respaldo.
 * Solo lectura y solo del negocio.
 */
function csvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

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

    const lines = [
      ['fecha', 'metodo', 'monto', 'propina', 'orden'].join(','),
      ...payload.sales.map((sale) =>
        [
          csvCell(sale.createdAt ? new Date(sale.createdAt).toISOString() : ''),
          csvCell(sale.method),
          csvCell(sale.amount.toFixed(2)),
          csvCell(sale.tip.toFixed(2)),
          csvCell(sale.orderId ?? ''),
        ].join(','),
      ),
    ];

    const date = new Date().toISOString().slice(0, 10);
    return new Response(`\uFEFF${lines.join('\n')}\n`, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="corte-${range}-${date}.csv"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('[BUSINESS_LEDGER_EXPORT]', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: 'No se pudo exportar el corte.' },
      { status: 500 },
    );
  }
}

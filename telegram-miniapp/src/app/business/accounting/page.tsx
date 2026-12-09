'use client';

import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, RefreshCw } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

/**
 * Mini contabilidad del afiliado LITE.
 *
 * Lo del día sin POS: ventas por método, propinas, ticket promedio y canjes.
 * Solo lectura.
 */

type Sale = {
  id: string;
  orderId: string | null;
  method: string;
  amount: number;
  tip: number;
  createdAt: string | null;
};

type Ledger = {
  range: 'today' | '7d';
  totals: {
    sales: number;
    tips: number;
    count: number;
    avgTicket: number;
    bunz: number;
    card: number;
    cash: number;
  };
  redemptions: { count: number; bunz: number };
  sales: Sale[];
};

const money = (n: number) => `$${Number(n || 0).toFixed(2)}`;

function methodLabel(method: string): string {
  if (method === 'BUNZ') return 'Bunz';
  if (method === 'CASH') return 'Efectivo';
  return 'Tarjeta';
}

function when(value: string | null): string {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export default function BusinessLedgerPage() {
  const [range, setRange] = useState<'today' | '7d'>('today');
  const [data, setData] = useState<Ledger | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (selected: 'today' | '7d') => {
    setLoading(true);
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch(`/api/business/accounting?range=${selected}`, {
        headers: headers || undefined,
        cache: 'no-store',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error || 'No se pudo cargar la contabilidad.');
        return;
      }
      setData(json as Ledger);
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(range);
  }, [load, range]);

  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch(`/api/business/accounting/export?range=${range}`, {
        headers: headers || undefined,
        cache: 'no-store',
      });
      if (!res.ok) {
        setError('No se pudo exportar el corte.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `corte-${range}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('No se pudo exportar el corte.');
    } finally {
      setExporting(false);
    }
  };

  const t = data?.totals;

  return (
    <div
      className="px-6 pb-6 max-w-2xl mx-auto w-full"
      style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 16px) + 24px)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Contabilidad</h1>
          <p className="mt-1 text-sm text-gray-500">Tus ventas, propinas y canjes.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void exportCsv()}
            disabled={exporting}
            className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => void load(range)}
            className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-gray-100 p-1">
        {([
          ['today', 'Hoy'],
          ['7d', '7 días'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setRange(key)}
            className={`rounded-xl py-2.5 text-xs font-black transition-colors ${
              range === key ? 'bg-black text-white' : 'text-gray-500'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
          {error}
        </p>
      )}

      {!data && loading && <p className="mt-6 text-sm text-gray-500">Cargando…</p>}

      {data && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {[
              ['Ventas', money(t?.sales ?? 0)],
              ['Ticket promedio', money(t?.avgTicket ?? 0)],
              ['Propinas', money(t?.tips ?? 0)],
              ['Canjes', `${data.redemptions.count}`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <p className="text-[10px] font-black uppercase tracking-wider text-gray-500">{label}</p>
                <p className="mt-1 text-xl font-black text-gray-900">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-[10px] font-black uppercase tracking-wider text-gray-500">Por método</p>
            <div className="mt-2 space-y-1.5 text-sm">
              {[
                ['Bunz', t?.bunz ?? 0],
                ['Tarjeta', t?.card ?? 0],
                ['Efectivo', t?.cash ?? 0],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex items-center justify-between">
                  <span className="text-gray-500">{label}</span>
                  <span className="font-black text-gray-900">{money(Number(value))}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 border-t border-gray-100 pt-2 text-[11px] text-gray-500">
              Canjes entregados: {data.redemptions.count} · {data.redemptions.bunz} Bunz
            </p>
          </div>

          <div className="mt-5">
            <p className="text-[11px] font-black uppercase tracking-wider text-gray-500">
              Movimientos ({data.sales.length})
            </p>
            {data.sales.length === 0 ? (
              <div className="mt-3 rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center">
                <BarChart3 className="mx-auto h-7 w-7 text-gray-400" />
                <p className="mt-2 text-xs font-bold text-gray-700">Sin movimientos en este periodo</p>
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {data.sales.map((sale) => (
                  <li
                    key={sale.id}
                    className="flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-3 shadow-sm"
                  >
                    <div>
                      <p className="text-sm font-black text-gray-900">{money(sale.amount)}</p>
                      <p className="text-[11px] text-gray-500">
                        {methodLabel(sale.method)}
                        {sale.tip > 0 ? ` · propina ${money(sale.tip)}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] text-gray-400">{when(sale.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

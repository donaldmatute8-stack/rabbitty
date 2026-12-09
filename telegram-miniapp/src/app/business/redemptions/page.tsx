'use client';

import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, RefreshCw } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

/**
 * Historial de canjes del negocio.
 *
 * Solo lectura: lo que el comercio ya validó (o tiene reservado) con su código.
 * Sirve para LITE y POS; responde “¿qué entregué y cuándo?”.
 */

interface Redemption {
  id: string;
  code: string;
  bunzCost: number;
  status: string;
  reservedAt: string | null;
  expiresAt: string | null;
  validatedAt: string | null;
  offerTitle: string;
  customerName: string;
}

const STATUS: Record<string, { label: string; className: string }> = {
  VALIDATED: { label: 'Entregado', className: 'bg-emerald-500/10 text-emerald-600' },
  RESERVED: { label: 'Reservado', className: 'bg-amber-500/10 text-amber-600' },
  EXPIRED: { label: 'Vencido', className: 'bg-gray-200 text-gray-600' },
  CANCELLED: { label: 'Cancelado', className: 'bg-red-500/10 text-red-600' },
};

function formatDate(value: string | null): string {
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

export default function BusinessRedemptionsPage() {
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/redemptions', {
        headers: headers || undefined,
        cache: 'no-store',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudo cargar el historial.');
        return;
      }
      setRedemptions(Array.isArray(data.redemptions) ? data.redemptions : []);
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div
      className="px-6 pb-6 max-w-2xl mx-auto w-full"
      style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 16px) + 24px)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Canjes</h1>
          <p className="mt-1 text-sm text-gray-500">
            Lo que entregaste con tus ofertas. Solo lectura.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void load();
          }}
          className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
          {error}
        </p>
      )}

      {loading && redemptions.length === 0 && (
        <p className="mt-6 text-sm text-gray-500">Cargando…</p>
      )}

      {!loading && redemptions.length === 0 && !error && (
        <div className="mt-8 rounded-3xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <ClipboardCheck className="mx-auto h-8 w-8 text-gray-400" />
          <p className="mt-3 text-sm font-black text-gray-800">Aún no hay canjes</p>
          <p className="mt-1 text-xs text-gray-500">
            Cuando valides el código de un Rabbitter, aparecerá aquí.
          </p>
        </div>
      )}

      <ul className="mt-5 space-y-2">
        {redemptions.map((item) => {
          const status = STATUS[item.status] ?? {
            label: item.status,
            className: 'bg-gray-200 text-gray-600',
          };
          return (
            <li
              key={item.id}
              className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-black text-gray-900">{item.offerTitle}</p>
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    {item.customerName} · código{' '}
                    <span className="font-mono font-bold">{item.code}</span>
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${status.className}`}>
                  {status.label}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-gray-500">
                <span>{item.bunzCost} Bunz</span>
                <span>
                  {item.validatedAt
                    ? `Entregado ${formatDate(item.validatedAt)}`
                    : item.reservedAt
                      ? `Reservado ${formatDate(item.reservedAt)}`
                      : '—'}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

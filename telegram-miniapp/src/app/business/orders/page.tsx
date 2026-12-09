'use client';

import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, RefreshCw } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

/**
 * Bandeja de pedidos del afiliado.
 *
 * Reutilizable por nicho y modelo: muestra pedidos de la app y de agregadores
 * (Uber Eats, Rappi, Didi) sin asumir POS ni menú. Solo lectura.
 */

type OrderRow = {
  id: string;
  status: string;
  channel: string | null;
  externalProvider: string | null;
  externalId: string | null;
  orderType: string | null;
  total: number;
  createdAt: string | null;
  itemsCount: number;
};

const STATUS: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Pendiente', className: 'bg-amber-500/10 text-amber-700' },
  PENDING_PAYMENT: { label: 'Por cobrar', className: 'bg-amber-500/10 text-amber-700' },
  CASH_PAYMENT_REQUESTED: { label: 'Pidió cuenta', className: 'bg-sky-500/10 text-sky-700' },
  PAID: { label: 'Pagado', className: 'bg-emerald-500/10 text-emerald-700' },
  COMPLETED: { label: 'Completado', className: 'bg-gray-200 text-gray-600' },
  CANCELLED: { label: 'Cancelado', className: 'bg-red-500/10 text-red-700' },
};

const CHANNEL_LABEL: Record<string, string> = {
  APP: 'App',
  UBER_EATS: 'Uber Eats',
  RAPPI: 'Rappi',
  DIDIFOOD: 'Didi Food',
  POS: 'POS',
};

function channelOf(order: OrderRow): string {
  if (order.externalProvider && CHANNEL_LABEL[order.externalProvider]) {
    return CHANNEL_LABEL[order.externalProvider];
  }
  if (order.channel && CHANNEL_LABEL[order.channel]) return CHANNEL_LABEL[order.channel];
  return 'Pedido';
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

export default function BusinessOrdersPage() {
  const [range, setRange] = useState<'today' | '7d'>('today');
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (selected: 'today' | '7d') => {
    setLoading(true);
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch(`/api/business/orders?range=${selected}`, {
        headers: headers || undefined,
        cache: 'no-store',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudieron cargar los pedidos.');
        return;
      }
      setOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(range);
  }, [load, range]);

  return (
    <div
      className="px-6 pb-6 max-w-2xl mx-auto w-full"
      style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 16px) + 24px)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Pedidos</h1>
          <p className="mt-1 text-sm text-gray-500">De la app y de tus plataformas.</p>
        </div>
        <button
          type="button"
          onClick={() => void load(range)}
          className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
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

      {loading && orders.length === 0 && <p className="mt-6 text-sm text-gray-500">Cargando…</p>}

      {!loading && orders.length === 0 && !error && (
        <div className="mt-8 rounded-3xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-gray-400" />
          <p className="mt-3 text-sm font-black text-gray-800">Sin pedidos en este periodo</p>
          <p className="mt-1 text-xs text-gray-500">
            Aquí aparecerán los pedidos de la app y de tus plataformas.
          </p>
        </div>
      )}

      <ul className="mt-5 space-y-2">
        {orders.map((order) => {
          const status = STATUS[order.status] ?? {
            label: order.status,
            className: 'bg-gray-200 text-gray-600',
          };
          return (
            <li
              key={order.id}
              className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-black text-gray-900">{channelOf(order)}</p>
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    {order.itemsCount} artículo{order.itemsCount === 1 ? '' : 's'} ·{' '}
                    {when(order.createdAt)}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${status.className}`}
                >
                  {status.label}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="font-black text-gray-900">${Number(order.total).toFixed(2)}</span>
                <span className="text-[11px] text-gray-400">
                  {order.orderType === 'DELIVERY'
                    ? 'Domicilio'
                    : order.orderType === 'DINE_IN'
                      ? 'En sitio'
                      : 'Para llevar'}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

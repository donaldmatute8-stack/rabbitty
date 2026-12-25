'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { BusinessPage, PageHeader, PortalCard, StatCard } from '@/components/business/BusinessUI';
import { PlatformBridge } from '@/lib/platform';

type LedgerData = {
  business: { id: string; name: string; remainingInventory: number | null };
  audit: { totalRewarded: number; countRewarded: number; totalRedeemed: number; countRedeemed: number; netFlow: number };
  statement: Array<{
    id: string;
    direction: 'INFLOW' | 'OUTFLOW';
    type: string;
    amount: number;
    counterparty: string;
    createdAt: string;
  }>;
};

export default function LedgerPage() {
  const [data, setData] = useState<LedgerData | null>(null);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (bid: string) => {
    setLoading(true);
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch(`/api/business/ledger?businessId=${encodeURIComponent(bid)}`, {
        headers: headers || undefined,
        cache: 'no-store',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || 'No se pudo cargar el libro.');
      setData(json as LedgerData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el libro.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
        const res = await fetch('/api/business', { headers: headers || undefined, cache: 'no-store' });
        const json = await res.json().catch(() => null);
        if (!alive || !json?.success || !json.business?.id) {
          if (alive) {
            setError('No encontramos tu negocio.');
            setLoading(false);
          }
          return;
        }
        setBusinessId(json.business.id);
        await load(json.business.id);
      } catch {
        if (alive) {
          setError('Sin conexión. Intenta de nuevo.');
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  const a = data?.audit;

  return (
    <BusinessPage>
      <PageHeader
        eyebrow="Dinero"
        title="Libro Bunz"
        subtitle="Auditoría de Bunz otorgados, canjeados y movimientos contables."
        actions={
          businessId ? (
            <button
              type="button"
              className="bp-btn bp-btn-secondary bp-btn-sm"
              onClick={() => void load(businessId)}
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Actualizar
            </button>
          ) : null
        }
      />
      {error ? (
        <div className="mb-4 rounded-2xl p-4 text-sm font-bold" style={{ background: 'var(--error-soft)', color: 'var(--error)' }}>
          {error}
        </div>
      ) : null}
      {loading && !data ? (
        <div className="bp-grid bp-grid-2 lg:grid-cols-3">
          <div className="bp-card h-32 animate-pulse" />
          <div className="bp-card h-32 animate-pulse" />
          <div className="bp-card h-32 animate-pulse" />
        </div>
      ) : data ? (
        <>
          <div className="bp-grid bp-grid-2 mb-5 lg:grid-cols-3">
            <StatCard
              label="Bunz otorgados"
              value={`-${Number(a?.totalRewarded ?? 0).toLocaleString('es-MX')} B`}
              hint={`${a?.countRewarded ?? 0} emisiones`}
              accent="#E91E63"
            />
            <StatCard
              label="Bunz canjeados"
              value={`+${Number(a?.totalRedeemed ?? 0).toLocaleString('es-MX')} B`}
              hint={`${a?.countRedeemed ?? 0} canjes`}
              accent="var(--success)"
            />
            <StatCard
              label="Flujo neto"
              value={`${(a?.netFlow ?? 0) >= 0 ? '+' : ''}${Number(a?.netFlow ?? 0).toLocaleString('es-MX')} B`}
              hint={
                data.business.remainingInventory != null
                  ? `Inventario: ${data.business.remainingInventory.toLocaleString('es-MX')} Bunz`
                  : 'Inventario ilimitado'
              }
            />
          </div>
          <PortalCard>
            <h2 className="m-0">Últimos movimientos del libro</h2>
            {data.statement.length === 0 ? (
              <div className="bp-empty mt-4">Sin movimientos contables registrados.</div>
            ) : (
              <ul className="m-0 mt-4 list-none space-y-2 p-0">
                {data.statement.map((row) => (
                  <li key={row.id} className="bp-card-soft flex items-center justify-between gap-3 !py-3">
                    <div className="min-w-0">
                      <p className="m-0 truncate text-[15px] font-black">
                        {row.direction === 'OUTFLOW' ? 'Recompensa a' : 'Canje de'} {row.counterparty}
                      </p>
                      <p className="m-0 mt-1 text-[12.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {new Date(row.createdAt).toLocaleString('es-MX', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <span
                      className="shrink-0 text-base font-black"
                      style={{ color: row.direction === 'OUTFLOW' ? '#F87171' : 'var(--success)' }}
                    >
                      {row.direction === 'OUTFLOW' ? '-' : '+'}
                      {Number(row.amount).toLocaleString('es-MX')} B
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </PortalCard>
        </>
      ) : null}
    </BusinessPage>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Users } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

interface ClientRow {
  id: string;
  user: { firstName: string | null; lastName: string | null; username: string | null };
  txs: number;
  orders: number;
  bunz: number;
  spent: number;
  lastVisit: string | null;
}

interface ClientsResponse {
  success?: boolean;
  clients?: ClientRow[];
  totals?: { clients: number; visits: number; bunz: number; spent: number };
  error?: string;
}

function formatDate(value: string | null) {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
  } catch {
    return '—';
  }
}

export default function ClientsPage() {
  const [data, setData] = useState<ClientsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/clients', { headers: headers || undefined, cache: 'no-store' });
      const json = (await res.json().catch(() => null)) as ClientsResponse | null;
      if (!res.ok || !json?.success) {
        setError(json?.error || 'No se pudieron cargar tus clientes.');
        setData(null);
        return;
      }
      setData(json);
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const clients = data?.clients ?? [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) => {
      const name = `${c.user.firstName || ''} ${c.user.lastName || ''} ${c.user.username || ''}`.toLowerCase();
      return name.includes(q);
    });
  }, [clients, query]);

  return (
    <div className="min-h-full px-4 pb-8 pt-5 md:px-8" style={{ color: 'var(--text-primary)' }}>
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-black uppercase tracking-[0.18em]" style={{ color: '#E91E63' }}>
              Portal de negocio
            </p>
            <h1 className="mt-1 text-3xl font-black tracking-tight">Clientes</h1>
            <p className="mt-1 text-base" style={{ color: 'var(--text-secondary)' }}>
              Personas que ya consumieron o pidieron en tu negocio.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="flex min-h-12 items-center gap-2 rounded-2xl px-4 text-[14px] font-extrabold disabled:opacity-50"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { label: 'Clientes', value: data?.totals?.clients ?? 0 },
            { label: 'Visitas', value: data?.totals?.visits ?? 0 },
            { label: 'Bunz ganados', value: data?.totals?.bunz ?? 0 },
            { label: 'Gasto total', value: `$${Number(data?.totals?.spent ?? 0).toFixed(0)}` },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-3xl p-4"
              style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
            >
              <p className="text-3xl font-black leading-none">{stat.value}</p>
              <p className="mt-2 text-[13px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                {stat.label}
              </p>
            </div>
          ))}
        </div>

        <label
          className="mb-4 flex min-h-12 items-center gap-2 rounded-2xl px-4"
          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
        >
          <Search size={18} style={{ color: 'var(--text-muted)' }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar cliente o usuario…"
            className="w-full bg-transparent text-base font-semibold outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
        </label>

        {loading && !data ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-3xl" style={{ background: 'var(--bg-elevated)' }} />
            ))}
          </div>
        ) : error ? (
          <div
            className="rounded-3xl p-6 text-center"
            style={{ background: 'var(--error-soft)', border: '1px solid rgba(248,113,113,0.35)' }}
          >
            <p className="text-base font-bold">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 min-h-11 rounded-xl px-4 text-sm font-black text-white"
              style={{ background: 'var(--rabbitty-pink)' }}
            >
              Reintentar
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div
            className="rounded-3xl p-8 text-center"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
          >
            <Users size={36} className="mx-auto mb-3" style={{ color: 'var(--text-muted)' }} />
            <p className="text-lg font-black">{clients.length === 0 ? 'Aún sin clientes' : 'Sin resultados'}</p>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
              {clients.length === 0
                ? 'Cuando alguien gane Bunz o haga un pedido con su cuenta, aparecerá aquí.'
                : 'Prueba con otro nombre o usuario.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((c) => {
              const fullName = [c.user.firstName, c.user.lastName].filter(Boolean).join(' ') || 'Rabbitter';
              const initial = (c.user.firstName || c.user.username || 'R').slice(0, 1).toUpperCase();
              return (
                <div
                  key={c.id}
                  className="flex items-center gap-4 rounded-3xl p-4"
                  style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}
                >
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-black text-white"
                    style={{ background: 'var(--rabbitty-pink)' }}
                  >
                    {initial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-black">{fullName}</p>
                    <p className="truncate text-sm" style={{ color: 'var(--text-secondary)' }}>
                      {c.user.username ? `@${c.user.username}` : 'Cliente Rabbitty'}
                      {' · '}última visita {formatDate(c.lastVisit)}
                    </p>
                    <p className="mt-1 text-[13px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                      {c.txs} visita{c.txs === 1 ? '' : 's'} · ${Number(c.spent || 0).toFixed(2)} en consumo
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-black" style={{ color: '#E91E63' }}>
                      {c.bunz}
                    </p>
                    <p className="text-[12px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                      Bunz ganados
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

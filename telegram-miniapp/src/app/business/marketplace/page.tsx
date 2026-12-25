'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Car,
  ExternalLink,
  PlugZap,
  Power,
  RefreshCw,
  Store,
  UploadCloud,
} from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

/**
 * Marketplace del afiliado (LITE y POS).
 *
 * El Store ID lo emite Uber Eats, no Rabbitty. Aquí el negocio guarda su tienda,
 * publica el menú y abre el pedido; el estado real se lee del servidor, nunca se
 * asume. Rappi y DiDi aparecen bloqueados porque no hay integración construida.
 */

type Step = {
  id: string;
  label: string;
  detail: string;
  state: 'done' | 'pending' | 'manual' | 'blocked';
};

type Connection = {
  id: string;
  storeId: string | null;
  status: 'PENDING' | 'CONNECTED' | 'DISABLED';
  autoAccept: boolean;
  deliveryMode: 'PLATFORM' | 'BYOC';
  lastSyncAt: string | null;
};

type Provider = {
  id: 'UBER_EATS' | 'RAPPI' | 'DIDIFOOD';
  label: string;
  available: boolean;
  reason: string | null;
  merchantUrl: string | null;
  connection: Connection | null;
  steps: Step[];
  ordersReceived: number;
};

type Overview = {
  success: true;
  business: { id: string; name: string; participationModel: string | null };
  branch: { id: string; name: string } | null;
  branches: Array<{ id: string; name: string }>;
  platform: { uberEatsConfigured: boolean; environment: string; missing: string[] };
  providers: Provider[];
};

const STEP_STYLE: Record<Step['state'], string> = {
  done: 'bg-emerald-500/10 text-emerald-700',
  pending: 'bg-amber-500/10 text-amber-700',
  blocked: 'bg-gray-200 text-gray-600',
  manual: 'bg-sky-500/10 text-sky-700',
};

const STEP_LABEL: Record<Step['state'], string> = {
  done: 'Listo',
  pending: 'Pendiente',
  blocked: 'En trámite',
  manual: 'Con Uber',
};

export default function BusinessMarketplacePage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [storeId, setStoreId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/marketplace', { headers: headers || undefined, cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error || 'No se pudo cargar el marketplace.');
        return;
      }
      setData(json as Overview);
      const uber = (json.providers as Provider[]).find((p) => p.id === 'UBER_EATS');
      if (uber?.connection?.storeId) setStoreId(uber.connection.storeId);
    } catch {
      setError('No se pudo cargar el marketplace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = useCallback(
    async (action: string, payload: Record<string, unknown> = {}, label = action) => {
      setBusy(label);
      setNotice('');
      setError('');
      try {
        const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
        const res = await fetch('/api/business/marketplace', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(headers || {}) },
          body: JSON.stringify({ action, ...payload }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || json?.success === false) {
          setError(json?.error || json?.message || 'No se pudo completar la acción.');
          return;
        }
        if (json?.message) setNotice(String(json.message));
        else if (action === 'connect') setNotice('Tienda guardada.');
        else if (action === 'sync-menu') setNotice('Menú publicado en Uber Eats.');
        else if (action === 'disconnect') setNotice('Marketplace desconectado.');
        await load();
      } catch {
        setError('No se pudo completar la acción.');
      } finally {
        setBusy('');
      }
    },
    [load],
  );

  const uber = data?.providers.find((p) => p.id === 'UBER_EATS');
  const others = data?.providers.filter((p) => p.id !== 'UBER_EATS') ?? [];
  const canWriteStore = storeId.trim().length >= 2 && !busy;

  return (
    <div
      className="mx-auto w-full max-w-2xl px-4 pb-24 text-gray-900"
      style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 16px) + 24px)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Marketplace</h1>
          <p className="mt-1 text-sm text-gray-500">Vende en Uber Eats desde Rabbitty.</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">{error}</p>
      )}
      {notice && (
        <p className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-700">
          {notice}
        </p>
      )}

      {loading && !data && <p className="mt-6 text-sm text-gray-500">Cargando…</p>}

      {!loading && !error && (!data || !data.branch) && (
        <div className="mt-8 rounded-3xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <p className="text-sm font-black text-gray-800">Sin sucursal activa</p>
          <p className="mt-1 text-xs text-gray-500">Necesitas una sucursal para conectar un marketplace.</p>
        </div>
      )}

      {data && uber && data.branch && (
        <section className="mt-6 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
              <Bike className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-black">{uber.label}</h2>
              <p className="text-xs text-gray-500">
                {data.branch ? data.branch.name : 'Sin sucursal'} · pedidos pagados por Uber, preparados por ti.
              </p>
            </div>
            {uber.connection?.storeId ? (
              uber.connection.status === 'CONNECTED' ? (
                <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-black text-emerald-700">
                  Conectado
                </span>
              ) : (
                <span className="rounded-full bg-sky-500/10 px-2 py-1 text-[10px] font-black text-sky-700">
                  Guardado
                </span>
              )
            ) : (
              <span className="rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-black text-amber-700">
                Sin conectar
              </span>
            )}
          </div>

          <ol className="mt-4 space-y-2">
            {uber.steps.map((step, index) => (
              <li key={step.id} className="flex items-start gap-3 rounded-2xl bg-gray-50 p-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-black text-gray-500">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-black text-gray-900">{step.label}</span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-gray-500">{step.detail}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${STEP_STYLE[step.state]}`}>
                  {STEP_LABEL[step.state]}
                </span>
              </li>
            ))}
          </ol>

          {uber.merchantUrl && (
            <a
              href={uber.merchantUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-[11px] font-bold text-emerald-700"
            >
              Abrir Uber Eats Manager <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {!data.platform.uberEatsConfigured && (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
              Tu parte se guarda, pero los pedidos no entrarán hasta que Uber apruebe la integración con Rabbitty.
              No depende de ti y no tienes que hacer nada más.
            </p>
          )}

          <div className="mt-4">
            <label className="block">
              <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-gray-400">
                Store ID de Uber Eats
              </span>
              <input
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                placeholder={uber.connection?.storeId ?? 'store_xxxxxxxx'}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-gray-400"
              />
            </label>
            <p className="mt-1 text-[11px] text-gray-500">
              Te lo da Uber Eats Manager al aprobar tu tienda (Configuración de la tienda).{" "}
              <a
                href="https://merchants.ubereats.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center font-bold text-emerald-700"
              >
                ¿Aún no tienes cuenta?
              </a>
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void act('connect', { storeId: storeId.trim(), autoAccept: true }, 'connect')}
                disabled={!canWriteStore}
                className="flex items-center gap-1.5 rounded-xl bg-black px-3.5 py-2.5 text-xs font-black text-white disabled:opacity-40"
              >
                <Store className="h-3.5 w-3.5" />
                {busy === 'connect' ? 'Guardando…' : uber.connection?.storeId ? 'Actualizar tienda' : 'Guardar tienda'}
              </button>

              <button
                type="button"
                onClick={() => void act('sync-menu', {}, 'sync')}
                disabled={!uber.connection?.storeId || Boolean(busy)}
                className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-xs font-bold text-gray-700 disabled:opacity-40"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                {busy === 'sync' ? 'Publicando…' : 'Publicar menú'}
              </button>

              <button
                type="button"
                onClick={() => void act('set-online', { online: true }, 'online')}
                disabled={!uber.connection?.storeId || Boolean(busy)}
                className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-xs font-bold text-gray-700 disabled:opacity-40"
              >
                <Power className="h-3.5 w-3.5" />
                Abrir tienda
              </button>

              {uber.connection?.storeId && uber.connection.status !== 'DISABLED' && (
                <button
                  type="button"
                  onClick={() => void act('disconnect', {}, 'disconnect')}
                  disabled={Boolean(busy)}
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700 disabled:opacity-40"
                >
                  Desconectar
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xs font-black uppercase tracking-wider text-gray-400">Otras plataformas</h2>
          <ul className="mt-2 space-y-2">
            {others.map((provider) => (
              <li
                key={provider.id}
                className="flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-4"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-400">
                  <PlugZap className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black text-gray-900">{provider.label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500">{provider.reason}</p>
                </div>
                <span className="shrink-0 rounded-full bg-gray-200 px-2 py-1 text-[10px] font-black text-gray-600">
                  Próximamente
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6 rounded-3xl border border-gray-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600">
            <Car className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black">Moverme (Uber rides)</h2>
            <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500">
              Abre la app de Uber con origen y destino precargados. Uber calcula el precio y asigna al conductor:
              Rabbitty no cobra ni intermedia el viaje. Funciona con o sin afiliación.
            </p>
          </div>
        </div>
        <a
          href="/move"
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-black px-3.5 py-2.5 text-xs font-black text-white"
        >
          Abrir Uber <ExternalLink className="h-3 w-3" />
        </a>
      </section>

      {data && !data.platform.uberEatsConfigured && (
        <p className="mt-4 flex items-start gap-2 text-[11px] text-gray-500">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Rabbitty está en trámite con Uber para la integración de pedidos. Mientras tanto Uber rides y tus Bunz
          siguen funcionando normal.
        </p>
      )}

      {data && data.providers.some((p) => p.ordersReceived > 0) && (
        <p className="mt-3 flex items-center gap-2 text-[11px] font-bold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Ya tienes pedidos de marketplace. Revísalos en Pedidos.
        </p>
      )}
    </div>
  );
}

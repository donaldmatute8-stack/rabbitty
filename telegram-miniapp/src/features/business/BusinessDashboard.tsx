'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Megaphone,
  QrCode,
  ScanLine,
  Sparkles,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import QRDiscovery from '@/components/QRDiscovery';
import { PlatformBridge } from '@/lib/platform';
import { ActionTile, BusinessPage, PortalCard, StatCard, StatusChip } from '@/components/business/BusinessUI';

interface BusinessProfile {
  id?: string;
  name?: string;
  category?: string;
  niche?: string;
  description?: string;
  address?: string;
  activeDays?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  timezone?: string | null;
  rewardPercentage?: number;
  rewardCapPct?: number;
  bunzBalance?: number;
  creditLimit?: number;
  creditUsed?: number;
  hops?: number;
  savedCount?: number;
  sharedCount?: number;
  scanCode?: number | null;
  participationModel?: string;
  capabilities?: Record<string, unknown> | null;
}

type Summary = {
  sales: number;
  avgTicket: number;
  count: number;
  bunz: number;
  card: number;
  cash: number;
};

type TxTotals = { delivered: number; count: number; clients: number };
type RecentTx = {
  id: string;
  firstName?: string | null;
  bunzMinted?: number | null;
  fiatAmount?: number | null;
  createdAt?: string | null;
};

function parseDays(raw: string | null | undefined): number[] {
  try {
    const arr = JSON.parse(raw || '[1,2,3,4,5,6,7]');
    if (!Array.isArray(arr)) return [1, 2, 3, 4, 5, 6, 7];
    return arr.map((d) => Number(d)).map((d) => (d === 0 ? 7 : d)).filter((d) => d >= 1 && d <= 7);
  } catch {
    return [1, 2, 3, 4, 5, 6, 7];
  }
}

function isOpenNow(biz: BusinessProfile): boolean {
  try {
    const tz = biz.timezone || 'America/Mexico_City';
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      hourCycle: 'h23',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date());
    const map: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
    const day = map[parts.find((p) => p.type === 'weekday')?.value || 'Mon'] ?? 1;
    const current = Number(parts.find((p) => p.type === 'hour')?.value || 0) * 60 + Number(parts.find((p) => p.type === 'minute')?.value || 0);
    if (!parseDays(biz.activeDays).includes(day)) return false;
    const toMin = (v: string | null | undefined, fb: number) => {
      const m = /^(\d{1,2}):(\d{2})$/.exec(v || '');
      return m ? Number(m[1]) * 60 + Number(m[2]) : fb;
    };
    const start = toMin(biz.startTime, 0);
    const end = toMin(biz.endTime, 24 * 60 - 1);
    return start <= end ? current >= start && current <= end : current >= start || current <= end;
  } catch {
    return true;
  }
}

export default function BusinessDashboard({ business }: { business: BusinessProfile }) {
  const router = useRouter();
  const rewardCap = Math.max(2, Number(business.rewardCapPct ?? 40));
  const [rewardRate, setRewardRate] = useState(Math.min(Number(business.rewardPercentage ?? 10), rewardCap));
  const [savingRate, setSavingRate] = useState(false);
  const [rateMessage, setRateMessage] = useState('');
  const [rateError, setRateError] = useState('');

  const [summary, setSummary] = useState<Summary | null>(null);
  const [txTotals, setTxTotals] = useState<TxTotals | null>(null);
  const [recentTx, setRecentTx] = useState<RecentTx[]>([]);
  const [loading, setLoading] = useState(true);
  const [signalsCount, setSignalsCount] = useState(0);
  const [topSignal, setTopSignal] = useState<{ headline: string; targetCount: number; type: string } | null>(null);
  const [activeCampaigns, setActiveCampaigns] = useState(0);
  const [showQr, setShowQr] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const h = headers || undefined;
      const [accRes, txRes, sigRes, campRes] = await Promise.all([
        fetch('/api/business/accounting?range=today', { headers: h, cache: 'no-store' }).catch(() => null),
        fetch(`/api/business/transactions?businessId=${encodeURIComponent(business.id || '')}`, { headers: h, cache: 'no-store' }).catch(() => null),
        fetch(`/api/business/growth-signals?businessId=${encodeURIComponent(business.id || '')}`, { headers: h, cache: 'no-store' }).catch(() => null),
        fetch(`/api/business/campaigns?businessId=${encodeURIComponent(business.id || '')}`, { headers: h, cache: 'no-store' }).catch(() => null),
      ]);
      const acc = accRes ? await accRes.json().catch(() => null) : null;
      if (acc?.success && acc.totals) {
        setSummary({
          sales: Number(acc.totals.sales || 0),
          avgTicket: Number(acc.totals.avgTicket || 0),
          count: Number(acc.totals.count || 0),
          bunz: Number(acc.totals.bunz || 0),
          card: Number(acc.totals.card || 0),
          cash: Number(acc.totals.cash || 0),
        });
      }
      const tx = txRes ? await txRes.json().catch(() => null) : null;
      if (tx?.success) {
        const totals = tx.currentTotals;
        const rows = Array.isArray(tx.transactions) ? tx.transactions : [];
        const unique = new Set(rows.map((t: { userId?: string }) => t.userId).filter(Boolean));
        setTxTotals({
          delivered: Number(totals?.delivered ?? rows.reduce((s: number, t: { bunzMinted?: number }) => s + Number(t.bunzMinted || 0), 0)),
          count: Number(totals?.count ?? rows.length),
          clients: Number(totals?.clients ?? unique.size),
        });
        setRecentTx(rows.slice(0, 4));
      }
      const sig = sigRes ? await sigRes.json().catch(() => null) : null;
      if (sig?.success && Array.isArray(sig.opportunities)) {
        setSignalsCount(sig.opportunities.length);
        const first = sig.opportunities[0];
        setTopSignal(first ? { headline: first.headline, targetCount: first.targetCount, type: first.type } : null);
      }
      const camp = campRes ? await campRes.json().catch(() => null) : null;
      if (camp?.success && Array.isArray(camp.campaigns)) {
        setActiveCampaigns(camp.campaigns.filter((c: { status?: string }) => c.status === 'ACTIVE').length);
      }
    } finally {
      setLoading(false);
    }
  }, [business.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNow = useMemo(() => isOpenNow(business), [business]);
  const hoursLabel = `${business.startTime || '00:00'} – ${business.endTime || '23:59'}`;
  const categoryLabel = business.category || business.niche || 'Negocio';
  const bunzStock = Number(business.bunzBalance || 0);

  const saveRate = async () => {
    setSavingRate(true);
    setRateMessage('');
    setRateError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business', {
        method: 'PATCH',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ rewardPercentage: rewardRate }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setRateError(data?.error || 'No se pudo guardar la tasa.');
        return;
      }
      PlatformBridge.hapticFeedback('success');
      setRateMessage(`Tasa guardada: ${rewardRate}% en Bunz.`);
    } catch {
      setRateError('Sin conexión. Intenta de nuevo.');
    } finally {
      setSavingRate(false);
    }
  };

  return (
    <BusinessPage>
      {/* Header del negocio */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="bp-eyebrow">Portal de negocio</p>
          <h1 className="m-0 mt-1 truncate">{business.name || 'Mi negocio'}</h1>
          <p className="bp-subtitle">
            {categoryLabel} · {hoursLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip tone={openNow ? 'success' : 'warn'}>{openNow ? 'Abierto ahora' : 'Cerrado ahora'}</StatusChip>
          <StatusChip>En la red Rabbitty</StatusChip>
        </div>
      </div>

      {/* Acciones principales */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <button type="button" className="bp-btn bp-btn-primary min-h-[64px] text-base" onClick={() => router.push('/business/scan')}>
          <ScanLine size={22} /> Escanear consumo
        </button>
        <button type="button" className="bp-btn bp-btn-secondary min-h-[64px] text-base" onClick={() => setShowQr(true)}>
          <QrCode size={22} /> Mi código
        </button>
      </div>

      {/* KPIs */}
      <div className="bp-grid bp-grid-2 bp-grid-4 mb-5">
        <StatCard
          label="Ventas hoy"
          value={`$${Number(summary?.sales ?? 0).toFixed(0)}`}
          hint={`${summary?.count ?? 0} venta${(summary?.count ?? 0) === 1 ? '' : 's'} hoy`}
          accent="#E91E63"
        />
        <StatCard
          label="Bunz dados"
          value={Number(txTotals?.delivered ?? 0).toLocaleString('es-MX')}
          hint="A Rabbititers en tu negocio"
        />
        <StatCard
          label="Clientes"
          value={Number(txTotals?.clients ?? 0).toLocaleString('es-MX')}
          hint="Con actividad registrada"
        />
        <StatCard
          label="Ticket promedio"
          value={`$${Number(summary?.avgTicket ?? 0).toFixed(0)}`}
          hint="Ventas de hoy"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-5">
          {/* Tasa de recompensa */}
          <PortalCard>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="bp-eyebrow">Crecimiento</p>
                <h2 className="m-0 mt-1">Tasa de recompensa</h2>
                <p className="m-0 mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Bunz que devuelves a tus clientes por cada consumo.
                </p>
              </div>
              <p className="m-0 text-4xl font-black leading-none" style={{ color: '#E91E63' }}>
                {rewardRate}%
              </p>
            </div>
            <input
              aria-label="Tasa de recompensa en porcentaje"
              type="range"
              min={2}
              max={rewardCap}
              value={rewardRate}
              onChange={(e) => {
                setRewardRate(Number(e.target.value));
                setRateMessage('');
                setRateError('');
              }}
              className="mt-5 w-full cursor-pointer accent-[#E91E63]"
            />
            <div className="mt-1 flex justify-between text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
              <span>2% mínimo</span>
              <span>{rewardCap}% máximo</span>
            </div>
            {rateError ? <p className="mt-2 text-sm font-bold" style={{ color: 'var(--error)' }}>{rateError}</p> : null}
            {rateMessage ? <p className="mt-2 text-sm font-bold" style={{ color: 'var(--success)' }}>{rateMessage}</p> : null}
            <button type="button" className="bp-btn bp-btn-primary mt-4 w-full sm:w-auto" onClick={() => void saveRate()} disabled={savingRate}>
              {savingRate ? 'Guardando…' : 'Guardar tasa'}
            </button>
          </PortalCard>

          {/* Accesos grandes */}
          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="m-0">Accesos rápidos</h2>
              <Link href="/business/more" className="inline-flex min-h-11 items-center text-sm font-extrabold" style={{ color: '#E91E63' }}>
                Ver todo
              </Link>
            </div>
            <div className="bp-grid bp-grid-2">
              <ActionTile href="/business/offers" icon={Ticket} title="Ofertas y stock" subtitle="Lo que pueden canjear con Bunz" />
              <ActionTile href="/business/orders" icon={ClipboardList} title="Pedidos" subtitle="App y plataformas" />
              <ActionTile href="/business/clients" icon={Users} title="Clientes" subtitle="Historial y frecuencia" />
              <ActionTile href="/business/accounting" icon={BarChart3} title="Dinero" subtitle="Ventas, propinas y canjes" />
              <ActionTile href="/business/campaigns" icon={Megaphone} title="Campañas" subtitle="Oportunidades y promociones" />
              <ActionTile href="/business/more" icon={BookOpen} title="Más opciones" subtitle="Canjes, turnos, reportes y ajustes" />
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {/* Oportunidades / campañas */}
          <PortalCard>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="bp-eyebrow">Motor de crecimiento</p>
                <h2 className="m-0 mt-1">Oportunidades</h2>
              </div>
              <Sparkles size={22} style={{ color: '#E91E63' }} />
            </div>
            {loading ? (
              <div className="mt-4 h-16 animate-pulse rounded-2xl" style={{ background: 'var(--bg-subtle)' }} />
            ) : topSignal ? (
              <>
                <p className="m-0 mt-3 text-base font-black">{topSignal.headline}</p>
                <p className="m-0 mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {topSignal.targetCount} cliente{topSignal.targetCount === 1 ? '' : 's'} en la audiencia · {signalsCount} señal{signalsCount === 1 ? '' : 'es'} detectada{signalsCount === 1 ? '' : 's'}
                </p>
              </>
            ) : (
              <p className="m-0 mt-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Sin señales críticas hoy. Tus clientes están activos.
              </p>
            )}
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
                Campañas activas: {activeCampaigns}
              </span>
              <Link href="/business/campaigns" className="bp-btn bp-btn-secondary bp-btn-sm">
                Ver campañas
              </Link>
            </div>
          </PortalCard>

          {/* Capacidad Bunz */}
          <PortalCard>
            <p className="bp-eyebrow">Bunz</p>
            <h2 className="m-0 mt-1">Capacidad para recibir</h2>
            <p className="m-0 mt-3 text-4xl font-black leading-none">{bunzStock.toLocaleString('es-MX')}</p>
            <p className="m-0 mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
              Bunz disponibles para honrar recompensas y canjes.
            </p>
            <Link href="/business/offers" className="bp-btn bp-btn-secondary bp-btn-sm mt-4">
              Ver ofertas y stock
            </Link>
          </PortalCard>

          {/* Comunidad */}
          {(business.hops || business.savedCount || business.sharedCount) ? (
            <PortalCard>
              <p className="bp-eyebrow">Comunidad</p>
              <h2 className="m-0 mt-1">Tracción social</h2>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  ['Hops', Number(business.hops || 0)],
                  ['Madrigueras', Number(business.savedCount || 0)],
                  ['Compartidos', Number(business.sharedCount || 0)],
                ].map(([label, value]) => (
                  <div key={String(label)} className="bp-card-soft !p-3">
                    <p className="m-0 text-xl font-black">{Number(value).toLocaleString('es-MX')}</p>
                    <p className="m-0 mt-1 text-[12.5px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                      {label}
                    </p>
                  </div>
                ))}
              </div>
            </PortalCard>
          ) : null}

          {/* Últimos movimientos */}
          {recentTx.length > 0 ? (
            <PortalCard>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="bp-eyebrow">Actividad</p>
                  <h2 className="m-0 mt-1">Últimos movimientos</h2>
                </div>
                <Link href="/business/accounting" className="inline-flex min-h-11 items-center text-sm font-extrabold" style={{ color: '#E91E63' }}>
                  Ver más
                </Link>
              </div>
              <ul className="m-0 mt-3 list-none space-y-2 p-0">
                {recentTx.map((t) => (
                  <li key={t.id} className="bp-card-soft flex items-center justify-between gap-3 !py-3">
                    <span className="truncate text-sm font-bold">{t.firstName || 'Rabbitter'}</span>
                    <span className="shrink-0 text-sm font-black" style={{ color: '#E91E63' }}>
                      +{Number(t.bunzMinted || 0)} Bunz
                    </span>
                  </li>
                ))}
              </ul>
            </PortalCard>
          ) : null}
        </div>
      </div>

      {showQr ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mi código Rabbitty"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setShowQr(false)}
        >
          <div
            className="bp-card relative flex w-full max-w-sm flex-col items-center text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => setShowQr(false)}
              className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full border-0"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              <X size={18} />
            </button>
            <p className="bp-eyebrow mb-2">Mi código</p>
            <h2 className="m-0">Muéstralo en caja</h2>
            <p className="m-0 mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
              El cliente lo escanea para identificarte y ganar Bunz.
            </p>
            <div className="mt-4">
              <QRDiscovery
                value={`rc:${business.scanCode ?? ''}`}
                variant="affiliate"
                size={220}
                revealMode="discovery"
                surfaceKey="biz-portal"
              />
            </div>
            <button
              type="button"
              className="bp-btn bp-btn-primary mt-4 w-full"
              onClick={() => {
                setShowQr(false);
                router.push('/business/scan');
              }}
            >
              <ScanLine size={18} /> Escanear un consumo
            </button>
          </div>
        </div>
      ) : null}
    </BusinessPage>
  );
}

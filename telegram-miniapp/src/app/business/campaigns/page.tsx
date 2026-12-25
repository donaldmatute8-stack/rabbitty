'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Megaphone, RefreshCw, Sparkles, Zap } from 'lucide-react';
import { BusinessPage, PageHeader, PortalCard, StatusChip } from '@/components/business/BusinessUI';
import { PlatformBridge } from '@/lib/platform';

type Signal = {
  id: string;
  type: string;
  headline: string;
  explanation: string;
  targetCount: number;
  suggestedAction: { rewardPercentage: number; maxBudgetBunz: number; validityHours: number };
};

type Campaign = {
  id: string;
  title: string;
  status: string;
  budgetSpent: number;
  budgetBunz: number;
  redemptionCount: number;
  message: string;
};

export default function CampaignsPage() {
  const router = useRouter();
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (bid: string) => {
    setLoading(true);
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const h = headers || undefined;
      const [sigRes, campRes] = await Promise.all([
        fetch(`/api/business/growth-signals?businessId=${encodeURIComponent(bid)}`, { headers: h, cache: 'no-store' }),
        fetch(`/api/business/campaigns?businessId=${encodeURIComponent(bid)}`, { headers: h, cache: 'no-store' }),
      ]);
      const sig = await sigRes.json().catch(() => null);
      const camp = await campRes.json().catch(() => null);
      if (!sigRes.ok || !sig?.success) throw new Error(sig?.error || 'No se pudieron cargar las oportunidades.');
      setSignals(Array.isArray(sig.opportunities) ? sig.opportunities : []);
      if (campRes.ok && camp?.success && Array.isArray(camp.campaigns)) setCampaigns(camp.campaigns);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las campañas.');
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
        const data = await res.json().catch(() => null);
        if (!alive || !data?.success || !data.business?.id) {
          if (alive) {
            setError('No encontramos tu negocio.');
            setLoading(false);
          }
          return;
        }
        setBusinessId(data.business.id);
        await load(data.business.id);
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

  const toggleCampaign = async (camp: Campaign) => {
    if (busyId) return;
    setBusyId(camp.id);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const action = camp.status === 'ACTIVE' ? 'PAUSE' : 'RESUME';
      const res = await fetch('/api/business/campaigns/manage', {
        method: 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId: camp.id, action }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.campaign?.status) {
        setCampaigns((prev) => prev.map((c) => (c.id === camp.id ? { ...c, status: data.campaign.status } : c)));
      } else {
        setError(data?.error || 'No se pudo actualizar la campaña.');
      }
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <BusinessPage>
      <PageHeader
        eyebrow="Crecimiento"
        title="Motor de crecimiento"
        subtitle="Oportunidades detectadas y campañas para reactivar clientes."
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

      <div className="grid gap-5 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center gap-2">
            <Sparkles size={20} style={{ color: '#E91E63' }} />
            <h2 className="m-0">Oportunidades para tu negocio</h2>
          </div>
          {loading ? (
            <div className="bp-card h-32 animate-pulse" />
          ) : signals.length === 0 ? (
            <div className="bp-empty">Sin señales críticas hoy. Tus clientes están activos.</div>
          ) : (
            <div className="space-y-3">
              {signals.map((sig) => (
                <PortalCard key={sig.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <StatusChip tone="warn">{sig.type === 'OFF_PEAK_HAPPY_HOUR' ? 'Hora valle' : 'Oportunidad'}</StatusChip>
                      <h3 className="m-0 mt-2">{sig.headline}</h3>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="m-0 text-lg font-black" style={{ color: '#E91E63' }}>
                        {sig.targetCount}
                      </p>
                      <p className="m-0 text-[12px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                        clientes
                      </p>
                    </div>
                  </div>
                  <p className="m-0 mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {sig.explanation}
                  </p>
                  <div className="bp-card-soft mt-3 flex flex-wrap items-center justify-between gap-2 !py-3">
                    <span className="text-sm font-bold" style={{ color: '#E91E63' }}>
                      +{sig.suggestedAction.rewardPercentage}% cashback en Bunz
                    </span>
                    <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                      Hasta {sig.suggestedAction.maxBudgetBunz} Bunz · {sig.suggestedAction.validityHours} h
                    </span>
                  </div>
                  <button
                    type="button"
                    className="bp-btn bp-btn-primary bp-btn-sm mt-3 w-full"
                    onClick={() => router.push(`/chat/bunzy?ref=opportunity_${sig.id}`)}
                  >
                    <Zap size={16} /> Activar con Bunzy
                  </button>
                </PortalCard>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center gap-2">
            <Megaphone size={20} style={{ color: '#E91E63' }} />
            <h2 className="m-0">Campañas registradas ({campaigns.length})</h2>
          </div>
          {loading ? (
            <div className="bp-card h-32 animate-pulse" />
          ) : campaigns.length === 0 ? (
            <div className="bp-empty">
              Aún no tienes campañas. Pídele a Bunzy en el chat: “Quiero crear una campaña de reactivación”.
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns.map((camp) => (
                <PortalCard key={camp.id}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="m-0">{camp.title}</h3>
                    <StatusChip tone={camp.status === 'ACTIVE' ? 'success' : 'neutral'}>
                      {camp.status === 'ACTIVE' ? 'Activa' : camp.status === 'PAUSED' ? 'Pausada' : camp.status}
                    </StatusChip>
                  </div>
                  {camp.message ? (
                    <p className="m-0 mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                      {camp.message}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    <span>
                      Presupuesto: <strong style={{ color: 'var(--text-primary)' }}>{camp.budgetSpent}</strong> / {camp.budgetBunz} Bunz
                    </span>
                    <span>
                      Canjes: <strong style={{ color: 'var(--success)' }}>{camp.redemptionCount}</strong>
                    </span>
                  </div>
                  {(camp.status === 'ACTIVE' || camp.status === 'PAUSED') ? (
                    <button
                      type="button"
                      className="bp-btn bp-btn-secondary bp-btn-sm mt-3 w-full"
                      disabled={busyId === camp.id}
                      onClick={() => void toggleCampaign(camp)}
                    >
                      {busyId === camp.id ? 'Guardando…' : camp.status === 'ACTIVE' ? 'Pausar campaña' : 'Reanudar campaña'}
                    </button>
                  ) : null}
                </PortalCard>
              ))}
            </div>
          )}
        </section>
      </div>
    </BusinessPage>
  );
}

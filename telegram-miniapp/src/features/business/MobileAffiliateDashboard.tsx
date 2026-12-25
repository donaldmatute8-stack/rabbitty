import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { QrCode, Inbox, Check, X, ArrowLeft, BookOpen, AlertTriangle, BarChart3, Users, Settings2, Zap, Megaphone, ChevronRight, Wallet } from 'lucide-react';
import RabbittyCode from '@/components/ui/RabbittyCode';
import QRDiscovery from '@/components/QRDiscovery';
import { PlatformBridge } from '@/lib/platform';

interface BusinessProfile {
  id?: string;
  scanCode?: number | null;
  name?: string;
  category?: string;
  ownerId?: string;
  status?: string;
  rewardPercentage?: number;
  /** Tope global de recompensa configurado (BUNZ_MAX_PCT). */
  rewardCapPct?: number;
  creditLimit?: number;
  creditUsed?: number;
  bunzBalance?: number;
  sandbox?: boolean;
  participationModel?: 'POS' | 'LITE' | string;
  package?: string;
  startTime?: string;
  endTime?: string;
  address?: string;
  logoUrl?: string | null;
  hops?: number;
  savedCount?: number;
  sharedCount?: number;
}

interface ReservationItem {
  id: string;
  title?: string;
  status: string;
  bunzCost?: number;
  user?: {
    firstName?: string;
  };
}

interface TransactionItem {
  userId?: string;
  bunzMinted?: number;
}

interface LedgerStatementRow {
  id: string;
  direction: 'INFLOW' | 'OUTFLOW';
  type: string;
  amount: number;
  counterparty: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

interface LedgerAuditData {
  business: {
    id: string;
    name: string;
    package: string | null;
    creditLimit: number;
    creditUsed: number;
    remainingInventory: number | null;
    isLowInventory: boolean;
  };
  audit: {
    totalRewarded: number;
    countRewarded: number;
    totalRedeemed: number;
    countRedeemed: number;
    netFlow: number;
  };
  statement: LedgerStatementRow[];
}

interface MobileAffiliateDashboardProps {
  business: BusinessProfile;
  telegramId?: string;
}

export default function MobileAffiliateDashboard({ business }: MobileAffiliateDashboardProps) {
  const router = useRouter();
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'analytics' | 'clients' | 'settings' | 'ledger' | 'campaigns' | null>(null);
  const rewardMaxPct = Math.max(2, business?.rewardCapPct ?? 50);
  const [rewardRate, setRewardRate] = useState(
    Math.min(business?.rewardPercentage || 21, rewardMaxPct),
  );
  const [savingRate, setSavingRate] = useState(false);
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [loadingRes, setLoadingRes] = useState(true);
  const [txCount, setTxCount] = useState(0);
  const [totalBunz, setTotalBunz] = useState(0);
  const [clientCount, setClientCount] = useState(0);
  const [clientList, setClientList] = useState<Array<{ user?: { firstName?: string; username?: string }; txs?: number; bunz?: number }>>([]);
  const [growthSignals, setGrowthSignals] = useState<Array<{ id: string; type: string; headline: string; explanation: string; targetCount: number; suggestedAction: { rewardPercentage: number; maxBudgetBunz: number; validityHours: number } }>>([]);
  const [affiliateCampaigns, setAffiliateCampaigns] = useState<Array<{ id: string; title: string; status: string; budgetSpent: number; budgetBunz: number; redemptionCount: number; message: string }>>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  
  // Paso C: Ledger audit state
  const [ledgerData, setLedgerData] = useState<LedgerAuditData | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);

  const saveRewardRate = async () => {
    setSavingRate(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders();
      await fetch('/api/business', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ rewardPercentage: rewardRate }),
      });
      PlatformBridge.hapticFeedback('success');
    } catch {}
    setSavingRate(false);
  };

  useEffect(() => {
    if (business?.ownerId) {
      PlatformBridge.getAuthHeaders()
        .then(headers => fetch(`/api/reservations`, { headers }))
        .then(res => res.json())
        .then(data => {
          if (data.success) setReservations((data.reservations as ReservationItem[]) || []);
        })
        .finally(() => setLoadingRes(false));
    }
  }, [business?.ownerId]);

  useEffect(() => {
    if (business?.id) {
      PlatformBridge.getAuthHeaders()
        .then(headers => {
          fetch(`/api/business/transactions?businessId=${business.id}`, { headers })
            .then(r => r.json())
            .then((data: { success?: boolean; transactions?: TransactionItem[]; currentTotals?: { delivered: number; redeemed: number; count: number; clients: number } }) => {
              if (data.success && data.transactions) {
                const uniqueClients = new Set(data.transactions.map((t) => t.userId));
                const totals = data.currentTotals;
                setTxCount(totals?.count ?? data.transactions.length);
                setClientCount(totals?.clients ?? uniqueClients.size);
                const total = data.transactions.reduce((sum: number, t) => sum + (t.bunzMinted || 0), 0);
                setTotalBunz(totals?.delivered ?? total);
              }
            })
            .catch(() => {});
          fetch(`/api/business/clients?limit=20`, { headers })
            .then(r => r.json())
            .then((data: { success?: boolean; clients?: Array<{ user?: { firstName?: string; username?: string }; txs?: number; bunz?: number }> }) => {
              if (data?.success && Array.isArray(data.clients)) setClientList(data.clients);
            })
            .catch(() => {});
        })
        .catch(() => {});

      // Fetch Growth Signals & Campaigns
      PlatformBridge.getAuthHeaders().then(headers => {
        setLoadingCampaigns(true);
        Promise.all([
          fetch(`/api/business/growth-signals?businessId=${business.id}`, { headers }).then(r => r.json()),
          fetch(`/api/business/campaigns?businessId=${business.id}`, { headers }).then(r => r.json()),
        ]).then(([signalsData, campaignsData]) => {
          if (signalsData?.success && signalsData.opportunities) {
            setGrowthSignals(signalsData.opportunities);
          }
          if (campaignsData?.success && campaignsData.campaigns) {
            setAffiliateCampaigns(campaignsData.campaigns);
          }
        }).catch(() => {}).finally(() => setLoadingCampaigns(false));
      });
    }
  }, [business?.id]);

  useEffect(() => {
    let active = true;
    if (!business?.id) return;

    Promise.resolve().then(() => {
      if (active) setLoadingLedger(true);
      return PlatformBridge.getAuthHeaders();
    })
      .then((headers) => fetch(`/api/business/ledger?businessId=${business.id}`, { headers }))
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        if (data.success) {
          setLedgerData(data as LedgerAuditData);
        }
      })
      .catch((err) => {
        console.error('[Affiliate Ledger] Fetch error:', err);
      })
      .finally(() => {
        if (active) setLoadingLedger(false);
      });

    return () => {
      active = false;
    };
  }, [business?.id]);

  // ── Candado biométrico del portal de negocio ──
  // Solo se muestra si el usuario activó biometría en Seguridad.
  const [bioGate, setBioGate] = useState<'checking' | 'locked' | 'open'>('checking');
  const [bioLabel, setBioLabel] = useState('Face ID');
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { isBiometricEnabled, biometricGateName } = await import('@/lib/securityVault');
        const enabled = await isBiometricEnabled();
        if (!alive) return;
        if (!enabled) return setBioGate('open');
        setBioLabel(await biometricGateName());
        setBioGate('locked');
      } catch {
        if (alive) setBioGate('open');
      }
    })();
    return () => { alive = false; };
  }, []);

  const unlockPortal = async () => {
    try {
      const { verifyBiometric } = await import('@/lib/securityVault');
      const res = await verifyBiometric(`Desbloquea tu portal de negocio con ${bioLabel}`);
      if (res.ok) {
        PlatformBridge.hapticFeedback('medium');
        setBioGate('open');
      }
    } catch { /* noop */ }
  };

  // ── Novedades para afiliados (comunicados oficiales de la plataforma) ──
  const [updates, setUpdates] = useState<{ unread: number; items: Array<{ deliveryId: string; title: string; createdAt: string; readAt?: string | null }> }>({ unread: 0, items: [] });
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const headers = await PlatformBridge.getAuthHeaders();
        const res = await fetch('/api/chat/bunzy-comunicados?audience=business', { headers });
        if (!res.ok) return;
        const data = await res.json();
        if (alive) setUpdates({ unread: Number(data.unread || 0), items: (data.items || []).slice(0, 3) });
      } catch { /* silencioso: no bloquea el dashboard */ }
    })();
    return () => { alive = false; };
  }, [business?.id]);

  const handleReservationStatus = async (id: string, status: string) => {
    try {
      const headers = await PlatformBridge.getAuthHeaders();
      const res = await fetch(`/api/reservations/${id}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (data.success) {
        setReservations(prev => prev.map(r => r.id === id ? { ...r, status } : r));
        PlatformBridge.hapticFeedback('light');
      } else {
        alert(data.error || 'Error al actualizar reserva');
      }
    } catch {
      alert('Error de conexión');
    }
  };

  if (business?.status === 'PENDING_VERIFICATION' || business?.status === 'PENDING') {
    return (
      <div 
        className="min-h-screen flex flex-col items-center justify-center p-8 text-center"
        style={{ 
          background: 'var(--bg-primary)', 
          color: 'var(--text-primary)',
          paddingTop: 'calc(max(var(--safe-top, 0px), 64px) + 32px)' 
        }}
      >
        <button
          onClick={() => {
            PlatformBridge.hapticFeedback('light');
            router.back();
          }}
          aria-label="Volver"
          className="absolute top-4 left-4 w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
          style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <ArrowLeft size={18} />
        </button>

        <div className="w-20 h-20 bg-amber-500/15 text-amber-500 rounded-full flex items-center justify-center mb-6 border border-amber-500/30">
          <span className="text-3xl">⏱️</span>
        </div>
        <h2 className="text-2xl font-black mb-3">Negocio en Revisión</h2>
        <p className="text-sm text-(--text-secondary) leading-relaxed max-w-sm mb-8">
          Estamos verificando la información de <strong>{business.name}</strong> para proteger la red. Este proceso toma entre 2 y 24 horas.
        </p>
      </div>
    );
  }

  if (bioGate === 'locked') {
    return (
      <div className="relative min-h-screen overflow-hidden" style={{ background: '#08060d', color: '#fff' }}>
        {/* Fondo de marca */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(110% 80% at 50% -10%, rgba(233,30,99,0.35) 0%, rgba(8,6,13,0) 58%), radial-gradient(80% 60% at 90% 110%, rgba(139,92,246,0.30) 0%, rgba(8,6,13,0) 60%)',
          }}
        />

        <div className="relative z-10 flex min-h-screen flex-col items-center justify-center px-8 text-center">
          {/* Identidad del negocio */}
          <div className="mb-10 flex flex-col items-center">
            <div
              className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-[26px] border"
              style={{ borderColor: 'rgba(233,30,99,0.45)', background: 'rgba(255,255,255,0.06)', boxShadow: '0 20px 50px -20px rgba(233,30,99,0.8)' }}
            >
              {business?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={business.logoUrl as string} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-3xl">🏪</span>
              )}
            </div>
            <p className="m-0 mt-3 text-[11px] font-black uppercase tracking-[0.25em] text-white/45">
              Portal de negocio
            </p>
            <h1 className="m-0 mt-1 text-xl font-black">{business?.name || 'Tu negocio'}</h1>
            <span
              className={`mt-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                business?.participationModel === 'LITE'
                  ? 'border-sky-400/40 bg-sky-400/10 text-sky-200'
                  : 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200'
              }`}
              title={
                business?.participationModel === 'LITE'
                  ? 'Negocio Lite: perfil, respaldo Bunz, ofertas y canjes. Sin POS.'
                  : 'Negocio con sistema del local (POS, caja, KDS).'
              }
            >
              {business?.participationModel === 'LITE' ? 'Negocio Lite' : 'Con POS'}
            </span>
          </div>

          {/* Candado biométrico con halo animado */}
          <div className="relative mb-8">
            <div className="absolute inset-0 animate-ping rounded-full bg-[#E91E63]/25" />
            <div
              className="relative flex h-24 w-24 items-center justify-center rounded-full"
              style={{
                background: 'linear-gradient(150deg, rgba(233,30,99,0.30) 0%, rgba(139,92,246,0.22) 100%)',
                border: '1px solid rgba(255,255,255,0.16)',
                boxShadow: '0 0 60px -12px rgba(233,30,99,0.75)',
              }}
            >
              <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 7V5a1 1 0 0 1 1-1h2M20 7V5a1 1 0 0 0-1-1h-2M4 17v2a1 1 0 0 0 1 1h2M20 17v2a1 1 0 0 1-1 1h-2" />
                <path d="M9 10v.01M15 10v.01M9.5 14.5a3.5 3.5 0 0 0 5 0" />
              </svg>
            </div>
          </div>

          <p className="m-0 max-w-[260px] text-[13px] leading-snug text-white/55">
            Confirma con {bioLabel} para ver ventas, clientes y ajustes de tu negocio.
          </p>

          <button
            type="button"
            onClick={unlockPortal}
            className="mt-7 w-full max-w-[280px] rounded-2xl py-4 text-sm font-black text-white active:scale-[0.98] transition-transform"
            style={{
              background: 'linear-gradient(135deg, #E91E63 0%, #8B5CF6 100%)',
              boxShadow: '0 18px 40px -16px rgba(233,30,99,0.85)',
            }}
          >
            Desbloquear con {bioLabel}
          </button>

          <button
            type="button"
            onClick={() => router.back()}
            className="mt-3 text-[12px] font-semibold text-white/40 underline-offset-4 hover:underline"
          >
            Volver
          </button>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen"
      style={{ 
        background: 'var(--bg-primary)', 
        color: 'var(--text-primary)',
        paddingBottom: 120 
      }}
    >
      {/* Top Header estilo burbuja con Volver y Pill central */}
      <div 
        className="sticky top-0 z-40 flex items-center justify-between px-4"
        style={{
          height: 'calc(56px + var(--safe-top, 0px))',
          paddingTop: 'var(--safe-top, 0px)',
          background: 'color-mix(in srgb, var(--bg-primary) 85%, transparent)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        {/* Back Button */}
        <button
          onClick={() => {
            PlatformBridge.hapticFeedback('light');
            router.back();
          }}
          aria-label="Volver"
          className="w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer border-none shrink-0"
          style={{
            background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <svg width="10" height="18" viewBox="0 0 10 18" fill="none">
            <path d="M9 1L1 9L9 17" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {/* Etiqueta discreta: la identidad del negocio ya vive en el hero */}
        <span className="text-[10px] font-black uppercase tracking-[0.22em]" style={{ color: 'var(--text-muted)' }}>
          Portal de negocio
        </span>

        {/* Right QR trigger */}
        <button
          onClick={() => {
            PlatformBridge.hapticFeedback('light');
            setShowCodeModal(true);
          }}
          aria-label="Código QR"
          className="w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer border-none shrink-0"
          style={{
            background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)',
            border: '1px solid var(--border-subtle)',
            color: '#E91E63',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <QrCode size={18} />
        </button>
      </div>

      <div className="px-4 pt-4 max-w-xl mx-auto">
        {/* ── Hero: identidad del negocio (una sola pieza, no bloques sueltos) ── */}
        <div
          className="relative mb-4 overflow-hidden rounded-3xl p-4"
          style={{
            background: 'color-mix(in srgb, var(--bg-elevated) 70%, transparent)',
            backdropFilter: 'blur(22px) saturate(170%)',
            WebkitBackdropFilter: 'blur(22px) saturate(170%)',
            border: '1px solid var(--border-subtle)',
            boxShadow: '0 18px 44px -24px rgba(233,30,99,0.55)',
          }}
        >
          <div
            className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(233,30,99,0.28), transparent 70%)' }}
          />

          <div className="relative flex items-center gap-3">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border"
              style={{ borderColor: 'rgba(233,30,99,0.35)', background: 'var(--bg-pressed)' }}
            >
              {business?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={business.logoUrl as string} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-2xl">🏪</span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-[15px] font-black" style={{ color: 'var(--text-primary)' }}>
                {business?.name || 'Tu negocio'}
              </p>
              <p className="m-0 mt-0.5 truncate text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                {business?.category || 'Afiliado'} · {business?.startTime || '00:00'}–{business?.endTime || '23:59'}
              </p>
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> En la red
              </span>
            </div>

            <button
              type="button"
              onClick={() => { PlatformBridge.hapticFeedback('light'); setShowCodeModal(true); }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[#E91E63] active:scale-95 transition-transform"
              style={{ background: 'rgba(233,30,99,0.12)', border: '1px solid rgba(233,30,99,0.30)' }}
              aria-label="Mi código QR"
            >
              <QrCode size={19} />
            </button>
          </div>

          <div className="relative mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { PlatformBridge.hapticFeedback('medium'); router.push('/business/scan'); }}
              className="rounded-2xl py-2.5 text-[12px] font-black text-white active:scale-[0.98] transition-transform"
              style={{ background: 'linear-gradient(135deg, #E91E63 0%, #8B5CF6 100%)' }}
            >
              Escanear consumo
            </button>
            <button
              type="button"
              onClick={() => { PlatformBridge.hapticFeedback('light'); setShowCodeModal(true); }}
              className="rounded-2xl py-2.5 text-[12px] font-black active:scale-[0.98] transition-transform"
              style={{ background: 'var(--bg-pressed)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)' }}
            >
              Mi código
            </button>
          </div>
        </div>

        {/* ── Novedades (solo afiliados) ── */}
        {(updates.unread > 0 || updates.items.length > 0) && (
          <button
            onClick={() => {
              PlatformBridge.hapticFeedback('light');
              router.push('/comunicados?audience=business');
            }}
            className="w-full text-left mb-4 rounded-2xl p-4 active:scale-[0.99] transition-transform cursor-pointer"
            style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)', boxShadow: 'var(--shadow-sm)' }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                <Megaphone size={14} className="text-[#E91E63]" /> Novedades
              </span>
              <span className="flex items-center gap-1">
                {updates.unread > 0 && (
                  <span className="rounded-full bg-[#E91E63] px-2 py-0.5 text-[10px] font-black text-white">
                    {updates.unread}
                  </span>
                )}
                <ChevronRight size={16} style={{ color: 'var(--text-muted)' }} />
              </span>
            </div>
            {updates.items.slice(0, 2).map((u) => (
              <p key={u.deliveryId} className="m-0 text-[12px] font-bold leading-snug truncate" style={{ color: 'var(--text-primary)' }}>
                {u.readAt ? '' : '• '}{u.title}
              </p>
            ))}
            {updates.items.length === 0 && (
              <p className="m-0 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Sin novedades por ahora.
              </p>
            )}
          </button>
        )}

        {/* ── Operación Lite: lo único que un negocio sin POS necesita a diario ── */}
        {business?.participationModel === 'LITE' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="mb-3 overflow-hidden rounded-3xl p-4"
            style={{
              background: 'linear-gradient(135deg, rgba(56,189,248,0.14) 0%, rgba(139,92,246,0.12) 100%)',
              border: '1px solid rgba(56,189,248,0.30)',
            }}
          >
            <p className="m-0 text-[10px] font-black uppercase tracking-[0.18em] text-sky-300">
              Operación Lite
            </p>
            <p className="m-0 mt-1 text-[13px] font-black" style={{ color: 'var(--text-primary)' }}>
              Das Bunz y validas canjes desde el teléfono. Sin caja ni terminal.
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { PlatformBridge.hapticFeedback('medium'); router.push('/business/scan'); }}
                className="flex items-center gap-2 rounded-2xl bg-sky-500 px-3 py-3 text-left text-gray-950"
              >
                <QrCode size={18} />
                <span className="text-[12px] font-black leading-tight">Dar Bunz<br />a un cliente</span>
              </button>
              <button
                type="button"
                onClick={() => { PlatformBridge.hapticFeedback('light'); setActiveSubTab('ledger'); }}
                className="flex items-center gap-2 rounded-2xl border border-white/12 bg-white/5 px-3 py-3 text-left"
              >
                <Wallet size={18} color="#E91E63" />
                <span className="text-[12px] font-black leading-tight" style={{ color: 'var(--text-primary)' }}>
                  Mi respaldo<br />
                  <span className="font-bold" style={{ color: 'var(--text-muted)' }}>
                    {Number(business?.bunzBalance || 0).toLocaleString('es-MX')} Bunz
                  </span>
                </span>
              </button>
            </div>

            <p className="m-0 mt-3 text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>
              Tu respaldo es lo que puedes honrar cuando un Rabbitter canjea aquí. Si baja,
              te avisamos antes de pausar tus ofertas.
            </p>
          </motion.div>
        )}

        {/* Métricas: una sola pieza (no cuatro tarjetas sueltas) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
          className="mb-3 overflow-hidden rounded-3xl"
          style={{
              background: 'color-mix(in srgb, var(--bg-elevated) 74%, transparent)',
              backdropFilter: 'blur(20px) saturate(170%)',
              WebkitBackdropFilter: 'blur(20px) saturate(170%)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-sm)',
            }}
        >
          <div className="grid grid-cols-4">
            {[
              { value: txCount.toLocaleString(), label: 'Tickets', tone: 'var(--text-primary)' },
              { value: clientCount.toLocaleString(), label: 'Clientes', tone: 'var(--text-primary)' },
              { value: String(business?.hops || 0), label: 'Hops', tone: '#F59E0B' },
              { value: totalBunz.toLocaleString(), label: 'Bunz dados', tone: '#E91E63' },
            ].map((m, i) => (
              <div
                key={m.label}
                className="py-3 text-center"
                style={{ borderLeft: i === 0 ? 'none' : '1px solid var(--border-subtle)' }}
              >
                <p className="m-0 text-[17px] font-black leading-none tracking-tight" style={{ color: m.tone }}>{m.value}</p>
                <p className="m-0 mt-1 text-[8.5px] font-black uppercase tracking-[0.12em]" style={{ color: 'var(--text-muted)' }}>{m.label}</p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Acciones: una pieza ancha + dos mosaicos, no tres filas de lista */}
        <div className="mb-4 grid grid-cols-2 gap-2">
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }}
            whileTap={{ scale: 0.985 }}
            onClick={() => { PlatformBridge.hapticFeedback('medium'); setActiveSubTab('campaigns'); }}
            className="col-span-2 flex items-center gap-3 overflow-hidden rounded-3xl p-4 text-left"
            style={{
              background: 'linear-gradient(135deg, rgba(233,30,99,0.16) 0%, rgba(139,92,246,0.14) 100%)',
              border: '1px solid rgba(233,30,99,0.30)',
              boxShadow: '0 16px 36px -26px rgba(233,30,99,0.85)',
            }}
          >
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white"
              style={{ background: 'linear-gradient(135deg, #E91E63 0%, #8B5CF6 100%)' }}
            >
              <Zap size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-black" style={{ color: 'var(--text-primary)' }}>Motor de crecimiento</span>
              <span className="mt-0.5 block truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {growthSignals.length > 0
                  ? `${growthSignals.length} oportunidades detectadas por Bunzy`
                  : 'Campañas flash y recuperación de clientes'}
              </span>
            </span>
            <ChevronRight size={17} style={{ color: '#E91E63' }} />
          </motion.button>

          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              PlatformBridge.hapticFeedback('medium');
              const encodedName = encodeURIComponent(business.name || 'Mi Negocio');
              const encodedRef = encodeURIComponent(business.id?.replace(/-/g, '').slice(0, 8) || 'afiliado');
              const encodedLogo = encodeURIComponent(business.logoUrl || '');
              const encodedNiche = encodeURIComponent(business.category || '');
              const bunzValue = encodeURIComponent(String(business.rewardPercentage || 25));
              const printKitUrl = `https://rabbitty.me/impresos?name=${encodedName}&ref=${encodedRef}&bunz=${bunzValue}&logo=${encodedLogo}&niche=${encodedNiche}`;
              void PlatformBridge.openExternalUrl(printKitUrl);
            }}
            className="flex flex-col items-start gap-2.5 rounded-3xl p-3.5 text-left"
            style={{
              background: 'color-mix(in srgb, var(--bg-elevated) 74%, transparent)',
              backdropFilter: 'blur(20px) saturate(170%)',
              WebkitBackdropFilter: 'blur(20px) saturate(170%)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[16px]"
              style={{ background: 'rgba(233,30,99,0.12)', border: '1px solid rgba(233,30,99,0.22)' }}
            >
              🖨️
            </span>
            <span>
              <span className="block text-[12.5px] font-black leading-tight" style={{ color: 'var(--text-primary)' }}>Kit de impresos</span>
              <span className="mt-0.5 block text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>Cartel A3 y habladores en PDF</span>
            </span>
          </motion.button>

          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              PlatformBridge.hapticFeedback('medium');
              router.push(`/business/reports${business?.id ? `?businessId=${business.id}` : ''}`);
            }}
            className="flex flex-col items-start gap-2.5 rounded-3xl p-3.5 text-left"
            style={{
              background: 'color-mix(in srgb, var(--bg-elevated) 74%, transparent)',
              backdropFilter: 'blur(20px) saturate(170%)',
              WebkitBackdropFilter: 'blur(20px) saturate(170%)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[16px]"
              style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.24)' }}
            >
              📊
            </span>
            <span>
              <span className="block text-[12.5px] font-black leading-tight" style={{ color: 'var(--text-primary)' }}>Cuadre de caja</span>
              <span className="mt-0.5 block text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>Ventas, IVA y PDF oficial</span>
            </span>
          </motion.button>

          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.13 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              PlatformBridge.hapticFeedback('medium');
              router.push('/business/marketplace');
            }}
            className="flex flex-col items-start gap-2.5 rounded-3xl p-3.5 text-left"
            style={{
              background: 'color-mix(in srgb, var(--bg-elevated) 74%, transparent)',
              backdropFilter: 'blur(20px) saturate(170%)',
              WebkitBackdropFilter: 'blur(20px) saturate(170%)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-[16px]"
              style={{ background: 'rgba(14,165,233,0.12)', border: '1px solid rgba(14,165,233,0.24)' }}
            >
              🛵
            </span>
            <span>
              <span className="block text-[12.5px] font-black leading-tight" style={{ color: 'var(--text-primary)' }}>Marketplace</span>
              <span className="mt-0.5 block text-[10.5px] leading-snug" style={{ color: 'var(--text-muted)' }}>Uber Eats y agregadores</span>
            </span>
          </motion.button>
        </div>

        {/* Operación: capacidad y tasa en una sola pieza, separadas por un filete */}
        <motion.div
          initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
          className="mb-4 overflow-hidden rounded-3xl"
          style={{
              background: 'color-mix(in srgb, var(--bg-elevated) 74%, transparent)',
              backdropFilter: 'blur(20px) saturate(170%)',
              WebkitBackdropFilter: 'blur(20px) saturate(170%)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-sm)',
            }}
        >
          <div className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="m-0 text-[13.5px] font-black" style={{ color: 'var(--text-primary)' }}>Capacidad para recibir</p>
                  {business?.sandbox && (
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-500">
                      Prueba
                    </span>
                  )}
                </div>
                <p className="m-0 mt-0.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  Los Rabbitters consumen Bunz hasta este límite.
                </p>
              </div>
              <div className="shrink-0 text-right">
                {(business?.bunzBalance || 0) > 0 ? (
                  <p className="m-0 text-[18px] font-black leading-none" style={{ color: '#E91E63' }}>
                    {(business?.bunzBalance || 0).toLocaleString()} B
                  </p>
                ) : (
                  <p className="m-0 text-[12px] font-bold" style={{ color: 'var(--text-muted)' }}>En revisión</p>
                )}
                {(business?.creditLimit || 0) > 0 && (
                  <p className="m-0 mt-0.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {(business?.bunzBalance || 0) > 0 ? 'autorizado' : 'propuesta'} {business?.creditLimit?.toLocaleString()} B
                  </p>
                )}
              </div>
            </div>
            {business?.sandbox && (
              <p className="m-0 mt-1.5 text-[10.5px] text-amber-500">
                Capacidad de prueba: se depura al cerrar el piloto, no tiene valor real.
              </p>
            )}
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          <div className="p-4">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="m-0 text-[13.5px] font-black" style={{ color: 'var(--text-primary)' }}>Tasa de recompensa</p>
                <p className="m-0 mt-0.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>Bunz que otorgas por cada consumo</p>
              </div>
              <p className="m-0 shrink-0 text-[22px] font-black leading-none" style={{ color: '#E91E63' }}>{rewardRate}%</p>
            </div>

            <div className="mt-3 h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--bg-subtle)' }}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${rewardRate}%` }}
                transition={{ duration: 1, delay: 0.3 }}
                className="h-full rounded-full"
                style={{ background: 'linear-gradient(90deg, #E91E63 0%, #8B5CF6 100%)' }}
              />
            </div>

            <input
              type="range"
              min="2"
              max={rewardMaxPct}
              value={rewardRate}
              onChange={(e) => setRewardRate(Number(e.target.value))}
              className="mt-3 w-full cursor-pointer accent-[#E91E63]"
            />
            <div className="mt-1 flex justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              <span>2% mínimo</span>
              <span>{rewardMaxPct}% máximo</span>
            </div>

            <button
              onClick={saveRewardRate}
              disabled={savingRate}
              className="mt-3 w-full rounded-2xl py-2.5 text-[12px] font-black text-white disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #E91E63 0%, #8B5CF6 100%)' }}
            >
              {savingRate ? 'Guardando…' : 'Guardar tasa'}
            </button>
          </div>
        </motion.div>

        {/* Stock Reservations */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}
          className="rounded-2xl p-4 mb-4"
          style={{ 
            background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', 
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-sm)'
          }}
        >
          <div className="flex items-center gap-2 mb-3">
            <Inbox size={18} className="text-[#E91E63]" />
            <h3 className="text-sm font-black m-0 text-(--text-primary)">Reservaciones Stock</h3>
            {reservations.filter(r => r.status === 'PENDING').length > 0 && (
              <span className="bg-[#E91E63] text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                {reservations.filter(r => r.status === 'PENDING').length}
              </span>
            )}
          </div>

          {loadingRes ? (
            <p className="text-xs text-(--text-muted)">Cargando...</p>
          ) : reservations.length === 0 ? (
            <p className="text-xs text-(--text-muted) m-0">No tienes reservaciones pendientes.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {reservations.map(res => (
                <div 
                  key={res.id} 
                  className="rounded-xl p-3"
                  style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="text-[13px] font-bold text-(--text-primary) m-0 mb-0.5">{res.title}</p>
                      <p className="text-[11px] text-(--text-muted) m-0">👤 Cliente: {res.user?.firstName || 'Usuario'}</p>
                    </div>
                    <span className="text-sm font-black text-[#E91E63]">{res.bunzCost} B</span>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      res.status === 'PENDING' ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30' :
                      res.status === 'CONFIRMED' ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30' :
                      'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                    }`}>
                      {res.status}
                    </span>
                    
                    {res.status === 'PENDING' && (
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleReservationStatus(res.id, 'REJECTED')} 
                          aria-label="Rechazar"
                          className="w-8 h-8 rounded-full bg-rose-500/15 text-rose-500 border border-rose-500/30 flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                        >
                          <X size={15} />
                        </button>
                        <button 
                          onClick={() => handleReservationStatus(res.id, 'CONFIRMED')} 
                          aria-label="Confirmar"
                          className="w-8 h-8 rounded-full bg-emerald-500 text-white border-none flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                        >
                          <Check size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>

        {/* Low Inventory Alert Banner */}
        {ledgerData?.business?.isLowInventory && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="rounded-2xl p-3.5 mb-4 flex items-center gap-3 border border-amber-500/30 bg-amber-500/10 text-amber-200"
          >
            <AlertTriangle className="text-amber-400 shrink-0" size={22} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-amber-300 m-0 leading-tight">Inventario de Bunz Bajo</p>
              <p className="text-[11px] text-amber-200/80 m-0 mt-0.5">
                Te quedan {ledgerData.business.remainingInventory?.toLocaleString()} Bunz. Recarga tu paquete para seguir otorgando recompensas.
              </p>
            </div>
            <button
              onClick={() => {
                PlatformBridge.hapticFeedback('light');
                setActiveSubTab('ledger');
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-400 text-black text-[11px] font-black border-none cursor-pointer active:scale-95 transition-transform shrink-0"
            >
              Auditar
            </button>
          </motion.div>
        )}

        {/* Tab Selection con Iconos Personalizados Rabbitty */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
          className="grid grid-cols-4 gap-1.5 mb-4"
        >
          <button 
            type="button"
            onClick={() => {
              PlatformBridge.hapticFeedback('light');
              setActiveSubTab(activeSubTab === 'analytics' ? null : 'analytics');
            }}
            className="rounded-2xl p-2.5 flex flex-col items-center gap-1.5 cursor-pointer transition-all border-none"
            style={{ 
              background: activeSubTab === 'analytics' ? 'rgba(233,30,99,0.18)' : 'var(--bg-elevated)', 
              border: activeSubTab === 'analytics' ? '1.5px solid #E91E63' : '1px solid var(--border-subtle)',
              color: activeSubTab === 'analytics' ? '#E91E63' : 'var(--text-secondary)'
            }}
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${activeSubTab === 'analytics' ? 'bg-[#E91E63]/20 text-[#E91E63]' : 'bg-white/5 text-(--text-muted)'}`}>
              <BarChart3 size={18} strokeWidth={2.4} />
            </div>
            <span className="text-[11px] font-extrabold tracking-tight">Analíticas</span>
          </button>

          <button 
            type="button"
            onClick={() => {
              PlatformBridge.hapticFeedback('light');
              setActiveSubTab(activeSubTab === 'ledger' ? null : 'ledger');
            }}
            className="rounded-2xl p-2.5 flex flex-col items-center gap-1.5 cursor-pointer transition-all border-none"
            style={{ 
              background: activeSubTab === 'ledger' ? 'rgba(233,30,99,0.18)' : 'var(--bg-elevated)', 
              border: activeSubTab === 'ledger' ? '1.5px solid #E91E63' : '1px solid var(--border-subtle)',
              color: activeSubTab === 'ledger' ? '#E91E63' : 'var(--text-secondary)'
            }}
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${activeSubTab === 'ledger' ? 'bg-[#E91E63]/20 text-[#E91E63]' : 'bg-white/5 text-(--text-muted)'}`}>
              <BookOpen size={18} strokeWidth={2.4} />
            </div>
            <span className="text-[11px] font-extrabold tracking-tight">Libro</span>
          </button>

          <button 
            type="button"
            onClick={() => {
              PlatformBridge.hapticFeedback('light');
              setActiveSubTab(activeSubTab === 'clients' ? null : 'clients');
            }}
            className="rounded-2xl p-2.5 flex flex-col items-center gap-1.5 cursor-pointer transition-all border-none"
            style={{ 
              background: activeSubTab === 'clients' ? 'rgba(233,30,99,0.18)' : 'var(--bg-elevated)', 
              border: activeSubTab === 'clients' ? '1.5px solid #E91E63' : '1px solid var(--border-subtle)',
              color: activeSubTab === 'clients' ? '#E91E63' : 'var(--text-secondary)'
            }}
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${activeSubTab === 'clients' ? 'bg-[#E91E63]/20 text-[#E91E63]' : 'bg-white/5 text-(--text-muted)'}`}>
              <Users size={18} strokeWidth={2.4} />
            </div>
            <span className="text-[11px] font-extrabold tracking-tight">Clientes</span>
          </button>

          <button 
            type="button"
            onClick={() => {
              PlatformBridge.hapticFeedback('light');
              setActiveSubTab(activeSubTab === 'settings' ? null : 'settings');
            }}
            className="rounded-2xl p-2.5 flex flex-col items-center gap-1.5 cursor-pointer transition-all border-none"
            style={{ 
              background: activeSubTab === 'settings' ? 'rgba(233,30,99,0.18)' : 'var(--bg-elevated)', 
              border: activeSubTab === 'settings' ? '1.5px solid #E91E63' : '1px solid var(--border-subtle)',
              color: activeSubTab === 'settings' ? '#E91E63' : 'var(--text-secondary)'
            }}
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${activeSubTab === 'settings' ? 'bg-[#E91E63]/20 text-[#E91E63]' : 'bg-white/5 text-(--text-muted)'}`}>
              <Settings2 size={18} strokeWidth={2.4} />
            </div>
            <span className="text-[11px] font-extrabold tracking-tight">Ajustes</span>
          </button>
        </motion.div>
      </div>

      {/* FULL SCREEN SLIDE-UP MODAL PARA SUBTABS (Analíticas, Libro, Clientes, Ajustes) */}
      <AnimatePresence>
        {activeSubTab && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col justify-end bg-black/75 backdrop-blur-md"
            onClick={() => setActiveSubTab(null)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full h-[92vh] max-h-[92vh] rounded-t-3xl flex flex-col overflow-hidden"
              style={{
                background: 'var(--bg-primary)',
                borderTop: '1px solid var(--border-subtle)',
                boxShadow: '0 -10px 40px rgba(0,0,0,0.5)',
              }}
            >
              {/* Grab handle indicator */}
              <div className="w-full flex items-center justify-center pt-3 pb-1 shrink-0">
                <div className="w-12 h-1.5 rounded-full bg-white/20" />
              </div>

              {/* Modal Top Header */}
              <div 
                className="flex items-center justify-between px-5 py-3 shrink-0"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#E91E63]/15 text-[#E91E63] flex items-center justify-center">
                    {activeSubTab === 'campaigns' && <Zap size={18} strokeWidth={2.4} />}
                    {activeSubTab === 'analytics' && <BarChart3 size={18} strokeWidth={2.4} />}
                    {activeSubTab === 'ledger' && <BookOpen size={18} strokeWidth={2.4} />}
                    {activeSubTab === 'clients' && <Users size={18} strokeWidth={2.4} />}
                    {activeSubTab === 'settings' && <Settings2 size={18} strokeWidth={2.4} />}
                  </div>
                  <div>
                    <h3 className="text-base font-black text-(--text-primary) m-0 leading-tight">
                      {activeSubTab === 'campaigns' && 'Motor Comercial y Campañas'}
                      {activeSubTab === 'analytics' && 'Métricas y Analíticas'}
                      {activeSubTab === 'ledger' && 'Libro Mayor Inmutable'}
                      {activeSubTab === 'clients' && `Clientes Frecuentes (${clientCount})`}
                      {activeSubTab === 'settings' && 'Ajustes del Comercio'}
                    </h3>
                    <p className="text-[11px] text-(--text-muted) m-0">
                      {activeSubTab === 'campaigns' && 'Growth Signals, Bunzy Co-Pilot y ROI'}
                      {activeSubTab === 'analytics' && 'Rendimiento y retorno de clientes'}
                      {activeSubTab === 'ledger' && 'Auditoría criptográfica y transacciones'}
                      {activeSubTab === 'clients' && 'Usuarios más recurrentes y puntos acumulados'}
                      {activeSubTab === 'settings' && 'Horarios y configuración de sucursal'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    PlatformBridge.hapticFeedback('light');
                    setActiveSubTab(null);
                  }}
                  aria-label="Cerrar modal"
                  className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer border-none"
                  style={{
                    background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)'
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Modal Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 pb-20">
                {/* SUBTAB: CAMPAIGNS & GROWTH SIGNALS */}
                {activeSubTab === 'campaigns' && (
                  <div className="space-y-4">
                    {/* Header Banner */}
                    <div className="p-4 rounded-2xl bg-linear-to-br from-pink-500/15 via-purple-500/10 to-amber-500/10 border border-pink-500/30">
                      <div className="flex items-center gap-2 mb-1.5">
                        <Zap size={18} className="text-[#E91E63]" />
                        <h4 className="text-sm font-black text-(--text-primary) m-0">Oportunidades de Retorno & Copiloto</h4>
                      </div>
                      <p className="text-xs text-(--text-secondary) m-0 leading-relaxed">
                        Detectamos patrones de consumo y horas valle para reactivar clientes con incentivos garantizados contra consumo real.
                      </p>
                    </div>

                    {/* Opportunities Section */}
                    <div className="space-y-3">
                      <h5 className="text-[11px] font-black uppercase tracking-wider text-(--text-muted) m-0">
                        Señales Detectadas en Tu Negocio
                      </h5>
                      {loadingCampaigns ? (
                        <div className="p-6 text-center text-xs text-(--text-muted)">Analizando señales de consumo...</div>
                      ) : growthSignals.length === 0 ? (
                        <div className="p-4 rounded-2xl text-center text-xs text-(--text-muted)" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                          No hay señales críticas hoy. ¡Tus clientes están acudiendo con normalidad!
                        </div>
                      ) : (
                        growthSignals.map((sig) => (
                          <div 
                            key={sig.id}
                            className="p-4 rounded-2xl space-y-3"
                            style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-500 mb-1">
                                  {sig.type === 'OFF_PEAK_HAPPY_HOUR' ? 'Hora Valle' : 'Reactivación'}
                                </span>
                                <h4 className="text-sm font-black text-(--text-primary) m-0">{sig.headline}</h4>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="text-xs font-black text-[#E91E63]">{sig.targetCount} clientes</span>
                                <p className="text-[10px] text-(--text-muted) m-0">Audiencia k-anon</p>
                              </div>
                            </div>

                            <p className="text-xs text-(--text-secondary) m-0 leading-relaxed">
                              {sig.explanation}
                            </p>

                            <div className="p-3 rounded-xl flex items-center justify-between text-xs" style={{ background: 'var(--bg-subtle)' }}>
                              <div>
                                <p className="text-[10px] uppercase text-(--text-muted) font-bold m-0">Incentivo Sugerido</p>
                                <p className="text-xs font-black text-[#E91E63] m-0">+{sig.suggestedAction.rewardPercentage}% Cashback en Bunz</p>
                              </div>
                              <div className="text-right">
                                <p className="text-[10px] uppercase text-(--text-muted) font-bold m-0">Tope de Presupuesto</p>
                                <p className="text-xs font-black text-(--text-primary) m-0">{sig.suggestedAction.maxBudgetBunz} Bunz</p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                PlatformBridge.hapticFeedback('medium');
                                router.push(`/chat/bunzy?ref=opportunity_${sig.id}`);
                              }}
                              className="w-full py-2.5 rounded-xl bg-linear-to-r from-[#E91E63] to-pink-600 text-white font-black text-xs border-none cursor-pointer flex items-center justify-center gap-2 active:scale-[0.98] transition-transform shadow-sm"
                            >
                              <span>🤖</span>
                              <span>Activar con Bunzy Co-Pilot</span>
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Active Affiliate Campaigns Section */}
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <h5 className="text-[11px] font-black uppercase tracking-wider text-(--text-muted) m-0">
                          Campañas Registradas ({affiliateCampaigns.length})
                        </h5>
                      </div>

                      {affiliateCampaigns.length === 0 ? (
                        <div className="p-4 rounded-2xl text-center text-xs text-(--text-muted)" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                          Aún no has creado campañas comerciales. Pídele a Bunzy en el chat: &ldquo;Quiero crear una campaña de reactivación&rdquo;.
                        </div>
                      ) : (
                        affiliateCampaigns.map((camp) => (
                          <div 
                            key={camp.id}
                            className="p-4 rounded-2xl space-y-2.5"
                            style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}
                          >
                            <div className="flex items-center justify-between">
                              <h4 className="text-sm font-black text-(--text-primary) m-0 truncate pr-2">{camp.title}</h4>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                camp.status === 'ACTIVE' 
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' 
                                  : camp.status === 'PAUSED'
                                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                  : 'bg-white/10 text-(--text-muted)'
                              }`}>
                                {camp.status === 'ACTIVE' ? 'Activa' : camp.status === 'PAUSED' ? 'Pausada' : camp.status}
                              </span>
                            </div>

                            <p className="text-xs text-(--text-secondary) m-0 line-clamp-2">
                              {camp.message}
                            </p>

                            <div className="flex items-center justify-between text-xs pt-1 border-t border-(--border-subtle)">
                              <span className="text-(--text-muted)">
                                Consumido: <strong className="text-(--text-primary)">{camp.budgetSpent}</strong> / {camp.budgetBunz} B
                              </span>
                              <span className="text-(--text-muted)">
                                Canjes: <strong className="text-emerald-400">{camp.redemptionCount}</strong>
                              </span>
                            </div>

                            {/* Control button: Pause / Resume */}
                            {(camp.status === 'ACTIVE' || camp.status === 'PAUSED') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    PlatformBridge.hapticFeedback('light');
                                    const nextAction = camp.status === 'ACTIVE' ? 'PAUSE' : 'RESUME';
                                    const headers = await PlatformBridge.getAuthHeaders();
                                    const res = await fetch('/api/business/campaigns/manage', {
                                      method: 'POST',
                                      headers: { ...headers, 'Content-Type': 'application/json' },
                                      body: JSON.stringify({ campaignId: camp.id, action: nextAction }),
                                    });
                                    const d = await res.json();
                                    if (d.success) {
                                      setAffiliateCampaigns(prev => prev.map(c => c.id === camp.id ? { ...c, status: d.campaign.status } : c));
                                    }
                                  } catch (err) {
                                    console.error('Error toggling campaign:', err);
                                  }
                                }}
                                className="w-full mt-1 py-2 rounded-xl text-xs font-bold border border-(--border-subtle) cursor-pointer transition-colors"
                                style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                              >
                                {camp.status === 'ACTIVE' ? 'Pausar Campaña' : 'Reanudar Campaña'}
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* SUBTAB: ANALYTICS */}
                {activeSubTab === 'analytics' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-4 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                        <p className="text-[11px] font-bold text-(--text-muted) uppercase m-0">Ticket Promedio</p>
                        <p className="text-2xl font-black text-[#E91E63] m-0 mt-1">
                          ${txCount > 0 ? (totalBunz / txCount * 10).toFixed(0) : 0} <span className="text-xs font-bold text-(--text-muted)">MXN</span>
                        </p>
                        <p className="text-[10px] text-(--text-muted) m-0 mt-1">Por visita registrada</p>
                      </div>

                      <div className="p-4 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                        <p className="text-[11px] font-bold text-(--text-muted) uppercase m-0">Retorno de Visita</p>
                        <p className="text-2xl font-black text-emerald-400 m-0 mt-1">
                          {clientCount > 0 ? (txCount / clientCount).toFixed(1) : 0}x
                        </p>
                        <p className="text-[10px] text-(--text-muted) m-0 mt-1">Visitas por cliente único</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl space-y-3" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                      <h4 className="text-xs font-black uppercase text-(--text-muted) m-0 tracking-wider">Desglose de Operaciones</h4>
                      <div className="flex justify-between items-center py-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <span className="text-xs text-(--text-secondary)">Total Bunz Distribuidos</span>
                        <span className="text-sm font-black text-(--text-primary)">{totalBunz.toLocaleString()} B</span>
                      </div>
                      <div className="flex justify-between items-center py-2" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <span className="text-xs text-(--text-secondary)">Total Escaneos y Consumos</span>
                        <span className="text-sm font-black text-(--text-primary)">{txCount.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between items-center py-2">
                        <span className="text-xs text-(--text-secondary)">Clientes Registrados</span>
                        <span className="text-sm font-black text-(--text-primary)">{clientCount.toLocaleString()}</span>
                      </div>
                    </div>

                    {/* Telemetría y Métricas Sociales del Comercio (Hops, Madriguera, Shares) */}
                    <div className="p-4 rounded-2xl space-y-3" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-black uppercase text-pink-400 m-0 tracking-wider">Descubrimiento & Tracción Social</h4>
                        <span className="text-[10px] font-mono text-zinc-400">En vivo</span>
                      </div>
                      
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="p-3 rounded-xl flex flex-col items-center justify-center text-center bg-pink-500/10 border border-pink-500/20">
                          <span className="text-base mb-1">🐾</span>
                          <span className="text-lg font-black text-(--text-primary)">
                            {(business?.hops || 0).toLocaleString()}
                          </span>
                          <span className="text-[9px] uppercase font-bold text-pink-400 mt-0.5">Hops Dados</span>
                        </div>

                        <div className="p-3 rounded-xl flex flex-col items-center justify-center text-center bg-amber-500/10 border border-amber-500/20">
                          <span className="text-base mb-1">🔖</span>
                          <span className="text-lg font-black text-(--text-primary)">
                            {(business?.savedCount || 0).toLocaleString()}
                          </span>
                          <span className="text-[9px] uppercase font-bold text-amber-400 mt-0.5">Madrigueras</span>
                        </div>

                        <div className="p-3 rounded-xl flex flex-col items-center justify-center text-center bg-cyan-500/10 border border-cyan-500/20">
                          <span className="text-base mb-1">↗️</span>
                          <span className="text-lg font-black text-(--text-primary)">
                            {(business?.sharedCount || 0).toLocaleString()}
                          </span>
                          <span className="text-[9px] uppercase font-bold text-cyan-400 mt-0.5">Compartidos</span>
                        </div>
                      </div>
                      <p className="text-[10px] text-(--text-muted) m-0 pt-1">
                        Métricas de engagement orgánico generadas desde el feed social Rabbitty y redes de mensajería (Telegram y WhatsApp).
                      </p>
                    </div>
                  </div>
                )}

                {/* SUBTAB: LEDGER (LIBRO CONTABLE) */}
                {activeSubTab === 'ledger' && (
                  <div className="space-y-4">
                    {loadingLedger ? (
                      <p className="text-xs text-(--text-muted) m-0 py-6 text-center">Consultando libro contable inmutable...</p>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3.5 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                            <p className="text-[10px] uppercase font-bold text-(--text-muted) m-0">Bunz Otorgados</p>
                            <p className="text-lg font-black text-rose-400 m-0 mt-0.5">
                              -{ledgerData?.audit.totalRewarded.toLocaleString() || 0} B
                            </p>
                            <p className="text-[10px] text-(--text-muted) m-0 mt-0.5">{ledgerData?.audit.countRewarded || 0} emisiones</p>
                          </div>
                          <div className="p-3.5 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                            <p className="text-[10px] uppercase font-bold text-(--text-muted) m-0">Bunz Canjeados</p>
                            <p className="text-lg font-black text-emerald-400 m-0 mt-0.5">
                              +{ledgerData?.audit.totalRedeemed.toLocaleString() || 0} B
                            </p>
                            <p className="text-[10px] text-(--text-muted) m-0 mt-0.5">{ledgerData?.audit.countRedeemed || 0} canjes</p>
                          </div>
                        </div>

                        <div className="p-4 rounded-2xl space-y-2" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                          <div className="flex justify-between items-center">
                            <span className="text-xs text-(--text-secondary)">Balance Inventario:</span>
                            <span className="text-xs font-black text-(--text-primary)">
                              {ledgerData?.business.remainingInventory !== null && ledgerData?.business.remainingInventory !== undefined
                                ? `${ledgerData.business.remainingInventory.toLocaleString()} Bunz`
                                : 'Ilimitado'}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-xs text-(--text-muted)">
                            <span>Flujo neto del comercio:</span>
                            <span className={`font-black ${((ledgerData?.audit.netFlow || 0) >= 0) ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {((ledgerData?.audit.netFlow || 0) >= 0 ? '+' : '')}{ledgerData?.audit.netFlow.toLocaleString()} B
                            </span>
                          </div>
                        </div>

                        <div>
                          <h5 className="text-[11px] font-black uppercase text-(--text-muted) mb-2 m-0 tracking-wider">
                            Últimos Movimientos del Ledger
                          </h5>
                          {!ledgerData?.statement || ledgerData.statement.length === 0 ? (
                            <p className="text-xs text-(--text-muted) m-0 py-4 text-center">Sin movimientos contables registrados.</p>
                          ) : (
                            <div className="flex flex-col gap-2">
                              {ledgerData.statement.map((row) => (
                                <div
                                  key={row.id}
                                  className="flex items-center justify-between p-3 rounded-xl text-xs"
                                  style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}
                                >
                                  <div className="min-w-0 pr-2">
                                    <p className="font-bold text-(--text-primary) m-0 truncate">
                                      {row.direction === 'OUTFLOW' ? 'Recompensa a' : 'Canje de'} {row.counterparty}
                                    </p>
                                    <p className="text-[10px] text-(--text-muted) m-0 mt-0.5">
                                      {new Date(row.createdAt).toLocaleDateString('es-MX', {
                                        month: 'short',
                                        day: 'numeric',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </p>
                                  </div>
                                  <span
                                    className={`font-black text-xs shrink-0 ${
                                      row.direction === 'OUTFLOW' ? 'text-rose-400' : 'text-emerald-400'
                                    }`}
                                  >
                                    {row.direction === 'OUTFLOW' ? '-' : '+'}{row.amount.toLocaleString()} B
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* SUBTAB: CLIENTS */}
                {activeSubTab === 'clients' && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => { setActiveSubTab(null); router.push('/business/clients'); }}
                      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm font-black"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Ver todos los clientes
                    </button>
                    {clientList.length === 0 ? (
                      <p className="text-xs text-(--text-muted) m-0 py-8 text-center">Aún no hay registros de clientes en esta sucursal.</p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {clientList.map((c, i) => (
                          <div 
                            key={i} 
                            className="flex justify-between items-center p-3.5 rounded-2xl text-xs" 
                            style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}
                          >
                            <div>
                              <p className="font-bold text-(--text-primary) m-0 text-sm">
                                {c.user?.firstName || 'Rabbitter'} (@{c.user?.username || 'user'})
                              </p>
                              <p className="text-[11px] text-(--text-muted) m-0 mt-0.5">{c.txs} visita(s) acumuladas</p>
                            </div>
                            <span className="font-black text-sm text-[#E91E63]">{c.bunz} Bunz</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* SUBTAB: SETTINGS */}
                {activeSubTab === 'settings' && (
                  <div className="space-y-3">
                    <div className="p-4 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                      <p className="font-bold text-xs uppercase text-(--text-muted) m-0 mb-1">Horario de Operación / Happy Hour</p>
                      <p className="text-sm font-black text-(--text-primary) m-0">
                        {business?.startTime || '00:00'} - {business?.endTime || '23:59'}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                      <p className="font-bold text-xs uppercase text-(--text-muted) m-0 mb-1">Dirección de la Sucursal</p>
                      <p className="text-sm font-semibold text-(--text-primary) m-0">
                        {business?.address || 'Sin dirección registrada'}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--bg-elevated) 72%, transparent)', backdropFilter: 'blur(18px) saturate(165%)', WebkitBackdropFilter: 'blur(18px) saturate(165%)', border: '1px solid var(--border-subtle)' }}>
                      <p className="font-bold text-xs uppercase text-(--text-muted) m-0 mb-1">Estado de Afiliación</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                        <p className="text-xs font-bold text-emerald-400 m-0">Negocio Verificado en Red Rabbitty</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modal Rabbitty Code Ampliado para Escaneo */}
      {showCodeModal && (
        <div 
          onClick={() => setShowCodeModal(false)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="flex flex-col items-center animate-in fade-in zoom-in duration-200">
            <QRDiscovery value={`rc:${business?.scanCode ?? ''}`} variant="affiliate" size={220} revealMode="discovery" surfaceKey="biz-portal" />

            {/* Esto era un <p> que parecía botón y no hacía nada. Ahora es la
                acción real: abrir el escáner del negocio. */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                PlatformBridge.hapticFeedback('medium');
                setShowCodeModal(false);
                router.push('/business/scan');
              }}
              className="mt-6 flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-6 py-2.5 text-sm font-black text-white backdrop-blur-md active:scale-95 transition-transform cursor-pointer"
            >
              <QrCode size={16} /> Escanear un consumo
            </button>

            <p className="mt-3 max-w-[240px] text-center text-[11px] leading-snug text-white/50">
              O muestra este código al cliente para que te identifique en su app.
            </p>
            <p className="mt-2 text-[11px] text-white/35">Toca fuera para cerrar</p>
          </div>
        </div>
      )}
    </div>
  );
}

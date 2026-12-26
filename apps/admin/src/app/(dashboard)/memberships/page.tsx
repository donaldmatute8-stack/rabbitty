"use client";

import RabbitterScannerModal from "@/components/RabbitterScannerModal";
import { useState, useEffect } from "react";
import { trpc } from "../../../lib/trpc-client";
import { Button, cn, toast, MembershipCard } from "@rabbitty/ui";
import { Ticket, Plus, Users, ScanLine, X, Trash2, Send, Gift, Edit3, UserPlus, Search } from "lucide-react";

type Interval = "MONTHLY" | "QUARTERLY" | "SEMIANNUAL" | "ANNUAL" | "ONE_TIME";
type BenefitType = "INCLUDED_PRODUCT" | "DISCOUNT_PCT" | "CREDIT_BALANCE" | "EVENT_ACCESS" | "BULK_PACK" | "MEMBER_CONSUMPTION";
type Reset = "DAILY" | "WEEKLY" | "MONTHLY" | "FIXED";

interface RuleDraft {
  type: BenefitType;
  quotaPerCycle: string;   // string: permite borrar/teclear libre — se valida al submit
  cycleResetType: Reset;
  discountPct?: number;
  creditBalance?: number;
  targetRefId?: string | null;
}

const INTERVAL_LABEL: Record<Interval, string> = {
  MONTHLY: "Mensual",
  QUARTERLY: "Trimestral",
  SEMIANNUAL: "Semestral",
  ANNUAL: "Anual",
  ONE_TIME: "Pago único",
};
const BENEFIT_LABEL: Record<BenefitType, string> = {
  INCLUDED_PRODUCT: "Producto incluido",
  DISCOUNT_PCT: "Descuento %",
  CREDIT_BALANCE: "Saldo de crédito",
  EVENT_ACCESS: "Acceso a evento",
  BULK_PACK: "Bolsa de consumos",
  MEMBER_CONSUMPTION: "Consumo del socio",
};
const RESET_LABEL: Record<Reset, string> = { DAILY: "Diario", WEEKLY: "Semanal", MONTHLY: "Mensual", FIXED: "Toda la vigencia" };

const ACCENT_PRESETS = [
  { name: "Neón 626", color: "#FF2D95" },
  { name: "Uva", color: "#A855F7" },
  { name: "Cian", color: "#22D3EE" },
  { name: "Menta", color: "#34D399" },
  { name: "Limón", color: "#EAB308" },
  { name: "Fuego", color: "#F97316" },
  { name: "Rubí", color: "#EF4444" },
  { name: "Café", color: "#C2703D" },
  { name: "Oro", color: "#D4AF37" },
  { name: "Plata", color: "#94A3B8" },
];

const NICHE_PRESETS: Record<string, { label: string; detail: string; tagline: string }> = {
  cafe: { label: "Café", detail: "Solo en {business}", tagline: "UNA FAMILIA, MÁS BENEFICIOS" },
  restaurant: { label: "Restaurante", detail: "Solo en {business}", tagline: "MESA DE FAMILIA" },
  gym: { label: "Gym / Fitness", detail: "Solo en {business}", tagline: "ENTRENA EN FAMILIA" },
  bakery: { label: "Panadería", detail: "Solo en {business}", tagline: "HECHO EN CASA" },
  bar: { label: "Bar", detail: "Solo en {business}", tagline: "LA NOCHE ES NUESTRA" },
  beauty: { label: "Belleza / Spa", detail: "Solo en {business}", tagline: "TU MOMENTO" },
  retail: { label: "Retail / Tienda", detail: "Solo en {business}", tagline: "MIEMBROS PRIMERO" },
  other: { label: "Otro", detail: "Solo en {business}", tagline: "UNA FAMILIA, MÁS BENEFICIOS" },
};

const inputCls = "w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm text-white outline-none focus:border-pink-500/60";

export default function MembershipsPage() {
  const utils = trpc.useUtils();
  const { data: businesses, isLoading: businessesLoading } = trpc.memberships.myBusinesses.useQuery(undefined, { retry: false });
  const [selected, setSelected] = useState<string>("");
  const businessId = selected || businesses?.[0]?.id || "";
  const [tab, setTab] = useState<"plans" | "members" | "courtesy" | "scanner">("plans");
  const [showForm, setShowForm] = useState(false);
  const [editPlan, setEditPlan] = useState<null | {
    planId: string; name: string; description: string | null; price: number; interval: Interval; rules: RuleDraft[];
    coverImageUrl?: string | null; badgeColor?: string | null; maxMembersLimit?: number | null;
    cardNiche?: string | null; cardDetail?: string | null; cardTagline?: string | null;
    isMarketplaceVisible?: boolean; category?: string | null; tags?: string[];
    foundingSlots?: number | null; trialDays?: number | null; featured?: boolean;
  }>(null);

  // GAP 7/8: revocación de pagadas + renovación de caja
  const revokePaid = trpc.memberships.revokePaidMembership.useMutation({
    onSuccess: () => { toast.info("Membresía revocada — su QR dejó de funcionar"); utils.memberships.listMembers.invalidate(); },
    onError: (e) => toast.error(e.message),
  });
  const renewPaid = trpc.memberships.renewPaidMembership.useMutation({
    onSuccess: (d) => {
      toast.success(`Renovada hasta ${d.newPeriodEnd ? new Date(d.newPeriodEnd).toLocaleDateString() : ""}`);
      utils.memberships.listMembers.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const [memberActionId, setMemberActionId] = useState<string | null>(null);
  const [usageFor, setUsageFor] = useState<{ id: string; name: string } | null>(null);
  const [grantPlan, setGrantPlan] = useState<{ id: string; name: string } | null>(null);
  const { data: usageData, isFetching: usageFetching } = trpc.memberships.listMemberUsage.useQuery(
    { subscriptionId: usageFor?.id ?? "" },
    { enabled: !!usageFor },
  );

  const enabled = !!businessId;
  const businessName = (businesses ?? []).find((b) => b.id === businessId)?.name ?? "Tu negocio";
  const { data: plans, isLoading: plansLoading } = trpc.memberships.listPlansAdmin.useQuery({ businessId }, { enabled });
  const { data: analytics } = trpc.memberships.businessAnalytics.useQuery({ businessId }, { enabled });
  const { data: loyalty } = trpc.memberships.loyaltyAnalytics.useQuery({ businessId }, { enabled });
  const { data: members } = trpc.memberships.listMembers.useQuery({ businessId }, { enabled: enabled && tab === "members" });

  const publish = trpc.memberships.publishPlanVersion.useMutation({
    onSuccess: () => { toast.success("Plan publicado"); utils.memberships.listPlansAdmin.invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  // ── Venta en caja: suscribir a un cliente (scanCode o @handle o teléfono) ──
  const [sellOpen, setSellOpen] = useState(false);
  const [sellPlanId, setSellPlanId] = useState<string>("");
  const [sellQuery, setSellQuery] = useState<string>("");
  const [sellResult, setSellResult] = useState<string>("");
  const lookupCustomer = trpc.pos.lookupRabbitter.useQuery(
    { query: sellQuery.trim() },
    { enabled: sellOpen && sellQuery.trim().length > 2, retry: false },
  );
  const sellSub = trpc.memberships.subscribe.useMutation({
    onSuccess: (d) => { setSellResult(`✅ Membresía activada (suscripción ${String(d.subscriptionId).slice(0, 8)}…) — el cliente ya puede mostrarla en su app`); utils.memberships.listMembers.invalidate(); },
    onError: (e) => setSellResult(`⚠️ ${e.message}`),
  });

  return (
    <div className="adm-page pb-10">
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <Ticket className="h-3.5 w-3.5" /> Lealtad
          </span>
          <h1>Membresías & planes</h1>
          <p>Planes, derechos de consumo y canje en caja. Todo en un solo lugar.</p>
        </div>
        <div className="adm-hero-side flex flex-wrap items-center gap-2">
          {businesses && businesses.length > 0 && (businesses.length > 1 || (businesses[0] as { isGod?: boolean }).isGod) && (
            <select className={cn(inputCls, "w-auto min-w-[150px]")} value={businessId} onChange={(e) => setSelected(e.target.value)} aria-label="Elegir negocio">
              {businesses.map((b) => <option key={b.id} value={b.id}>{(b as { isGod?: boolean }).isGod ? "👑 " : ""}{b.name}</option>)}
            </select>
          )}
          <a
            href={`https://www.rabbitty.me/impresos?line=membership${businessId ? `&businessId=${businessId}` : ""}`}
            target="_blank"
            rel="noopener noreferrer"
            className="adm-btn no-underline"
          >
            🖨️ Impresos del Club
          </a>
          <Button onClick={() => setShowForm(true)} disabled={!enabled}><Plus className="w-4 h-4 mr-1" /> Nuevo plan</Button>
        </div>
      </section>

      <nav className="adm-tabs" aria-label="Secciones de membresías">
        {([["plans", "Planes", Ticket], ["members", "Miembros", Users], ["courtesy", "Cortesías", Gift], ["scanner", "Canje en caja", ScanLine]] as const).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn("adm-tab cursor-pointer", tab === k && "is-active")}
            aria-current={tab === k ? "page" : undefined}
          >
            <Icon className="w-3.5 h-3.5 mr-1" /> {label}
          </button>
        ))}
      </nav>

      {!enabled && businessesLoading && (
        <div className="adm-card adm-card-pad max-w-lg">
          <p className="m-0 text-sm font-bold" style={{ color: "var(--adm-text)" }}>Cargando membresías…</p>
          <p className="m-0 mt-1 text-[12px]" style={{ color: "var(--adm-text-3)" }}>
            Estamos resolviendo tus negocios y planes.
          </p>
        </div>
      )}

      {!enabled && !businessesLoading && (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-sm text-white/60 max-w-lg">
          <p className="font-bold text-white mb-1">Sin negocios asociados</p>
          <p>Tu cuenta no administra ningún negocio. Usa la <b>Vista Tenant</b> (impersonación desde God Shell) para gestionar las membresías de un afiliado.</p>
        </div>
      )}

      {enabled && analytics && tab === "plans" && (
        <section className="adm-kpi-grid" aria-label="Resumen de membresías">
          <div className="adm-kpi" data-tone="pink">
            <div className="adm-kpi-top">
              <span className="adm-kpi-label">Miembros activos</span>
              <span className="adm-kpi-icon"><Users className="h-4 w-4" /></span>
            </div>
            <p className="adm-kpi-value">{analytics.activeMembers}</p>
            <p className="adm-kpi-hint">Con membresía vigente</p>
          </div>
          <div className="adm-kpi" data-tone="emerald">
            <div className="adm-kpi-top">
              <span className="adm-kpi-label">MRR</span>
              <span className="adm-kpi-icon"><Ticket className="h-4 w-4" /></span>
            </div>
            <p className="adm-kpi-value text-emerald-400">${Math.round(analytics.mrr).toLocaleString()}</p>
            <p className="adm-kpi-hint">Ingreso recurrente mensual</p>
          </div>
          <div className="adm-kpi" data-tone="blue">
            <div className="adm-kpi-top">
              <span className="adm-kpi-label">Retención 30d</span>
              <span className="adm-kpi-icon"><Users className="h-4 w-4" /></span>
            </div>
            <p className="adm-kpi-value">{analytics.retention30d == null ? "—" : `${analytics.retention30d}%`}</p>
            <p className="adm-kpi-hint">Socios que renuevan/continúan</p>
          </div>
          <div className="adm-kpi" data-tone="amber">
            <div className="adm-kpi-top">
              <span className="adm-kpi-label">Churn 30d</span>
              <span className="adm-kpi-icon"><Users className="h-4 w-4" /></span>
            </div>
            <p className="adm-kpi-value">{analytics.churnRate30d == null ? "—" : `${analytics.churnRate30d}%`}</p>
            <p className="adm-kpi-hint">Socios que no renovaron</p>
          </div>
        </section>
      )}

      {enabled && tab === "plans" && (analytics || loyalty) && (
        <details className="adm-card adm-card-pad">
          <summary className="cursor-pointer select-none flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="block text-[13.5px] font-extrabold" style={{ color: "var(--adm-text)" }}>
                Analíticas avanzadas y bono de lealtad
              </strong>
              <span className="block text-[11.5px] mt-0.5" style={{ color: "var(--adm-text-3)" }}>
                A/B de avisos, apertura, favoritos, demanda semanal, niveles, recompensas y referidos.
              </span>
            </span>
            <span className="adm-chip">Mostrar / ocultar</span>
          </summary>
          <div className="mt-4 space-y-4">
      {enabled && analytics && (
        <div className="space-y-2">
          {/* Retención y lealtad (Fase 15.2.3) */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/10 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-300/60">Churn 30d</p>
              <p className="mt-1 text-2xl font-black text-rose-300">
                {analytics.churnRate30d == null ? "—" : `${analytics.churnRate30d}%`}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/60">Retención 30d</p>
              <p className="mt-1 text-2xl font-black text-emerald-300">
                {analytics.retention30d == null ? "—" : `${analytics.retention30d}%`}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Renovaciones</p>
              <p className="mt-1 text-2xl font-black text-white">{analytics.renewals}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Canjes por socio</p>
              <p className="mt-1 text-2xl font-black text-white">{analytics.redemptionsPerMember}</p>
            </div>
          </div>

          {/* A/B del aviso: tratamiento vs control */}
          <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-white/60">
            <span className="font-bold uppercase tracking-wider text-white/35">A/B aviso</span>
            <span className="ml-2">
              Tratamiento <b className="text-white">{analytics.ab?.treatment?.rate == null ? "—" : `${analytics.ab.treatment.rate}%`}</b>
              {" "}({analytics.ab?.treatment?.converted ?? 0}/{analytics.ab?.treatment?.sent ?? 0})
            </span>
            <span className="ml-3">
              Control <b className="text-white">{analytics.ab?.control?.rate == null ? "—" : `${analytics.ab.control.rate}%`}</b>
              {" "}({analytics.ab?.control?.converted ?? 0}/{analytics.ab?.control?.sent ?? 0})
            </span>
            <span className="ml-3 text-white/35">control = sin envío, misma medición</span>
          </div>

          {/* Desempeño de los avisos "ya te alcanza" */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Avisos 30d</p>
              <p className="mt-1 text-lg font-black text-white">{analytics.nudges.sent}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Apertura</p>
              <p className="mt-1 text-lg font-black text-white">
                {analytics.nudges.openRate == null ? "—" : `${analytics.nudges.openRate}%`}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/60">Conversión</p>
              <p className="mt-1 text-lg font-black text-emerald-300">
                {analytics.nudges.conversionRate == null ? "—" : `${analytics.nudges.conversionRate}%`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Socios con favorito</p>
              <p className="mt-1 text-lg font-black text-white">
                {analytics.favoriteMembersShare == null ? "—" : `${analytics.favoriteMembersShare}%`}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Demanda semanal</p>
              <p className="mt-1 text-[11px] text-white/70 leading-snug">
                {analytics.weeklyDemand.length === 0
                  ? "—"
                  : analytics.weeklyDemand
                      .slice(0, 3)
                      .map((d) => `${d.label} · ${d.unitsPerWeek}`)
                      .join("  ·  ")}
              </p>
            </div>
          </div>

          {analytics.topCategories && analytics.topCategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/45">
              <span className="font-bold uppercase tracking-wider text-white/35">Categorías</span>
              {analytics.topCategories.map((c) => (
                <span
                  key={c.label}
                  className="rounded-full px-2 py-0.5 font-bold"
                  style={{ color: '#93C5FD', background: 'rgba(147,197,253,0.12)', border: '1px solid rgba(147,197,253,0.35)' }}
                >
                  {c.label} · {c.members}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-white/60">
            <span className="font-bold uppercase tracking-wider text-white/35">Lista de deseos</span>
            <span><b className="text-white">{analytics.wishlist.active}</b> activos</span>
            <span><b className="text-white">{analytics.wishlist.giftsPaid}</b> regalos pagados</span>
            <span><b className="text-emerald-300">{analytics.wishlist.giftsRedeemed}</b> canjeados</span>
            {analytics.wishlist.redeemedValue > 0 && (
              <span className="text-emerald-300">${analytics.wishlist.redeemedValue.toLocaleString()} canjeado</span>
            )}
          </div>

          {analytics.topFavorites && analytics.topFavorites.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/45">
              <span className="font-bold uppercase tracking-wider text-white/35">Favoritos</span>
              {analytics.topFavorites.map((f) => (
                <span
                  key={f.label}
                  className="rounded-full px-2 py-0.5 font-bold"
                  style={{ color: '#F0ABFC', background: 'rgba(240,171,252,0.12)', border: '1px solid rgba(240,171,252,0.35)' }}
                >
                  {f.label} · {f.members}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/45">
            <span className="font-bold uppercase tracking-wider text-white/35">Lealtad</span>
            {(
              [
                ["BRONZE", "Bronce", "#C97B4A"],
                ["SILVER", "Plata", "#A8B3C1"],
                ["GOLD", "Oro", "#FFD166"],
              ] as const
            ).map(([key, label, color]) => (
              <span
                key={key}
                className="rounded-full px-2 py-0.5 font-bold"
                style={{ color, background: `${color}1f`, border: `1px solid ${color}44` }}
              >
                {label} {analytics.loyaltyTiers[key]}
              </span>
            ))}
            <span className="ml-1">· Antigüedad media {analytics.avgTenureDays} días</span>
          </div>
        </div>
      )}

      {/* ── Bono de lealtad: pozo vs. bonificado (15.2.2) ── */}
      {enabled && loyalty && (
        <section className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white m-0">Bono de lealtad</h2>
              <p className="text-[11px] text-white/45 m-0 mt-0.5">
                Últimos {loyalty.windowDays} días · se paga de un pozo respaldado por el neto de la membresía
              </p>
            </div>
            <span className="text-[10px] font-black uppercase tracking-wider text-white/35">
              Plata +10 % · Oro +20 % · tope {loyalty.maxPerOrder}/ticket
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-xl border border-purple-500/20 bg-purple-500/10 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-purple-300/60">Bonificado</p>
              <p className="mt-1 text-xl font-black text-purple-200">{loyalty.bonusTotal.toLocaleString()} B</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Pozo disponible</p>
              <p className="mt-1 text-xl font-black text-white">{loyalty.poolTotal.toLocaleString()} B</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Consumo del pozo</p>
              <p className="mt-1 text-xl font-black text-white">
                {loyalty.poolUsedPct == null ? "—" : `${loyalty.poolUsedPct}%`}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Órdenes bonificadas</p>
              <p className="mt-1 text-xl font-black text-white">{loyalty.bonusCount}</p>
            </div>
          </div>

          {loyalty.bonusTotal === 0 ? (
            <p className="text-[11.5px] text-white/45 m-0">
              Aún sin bonos: los socios <b>Bronce</b> (0–1 renovaciones) no bonifican y el bono empieza en
              <b> Plata</b> (2 renovaciones). El pozo solo se emite si el socio compra; si no, no se crea nada.
            </p>
          ) : (
            <div className="space-y-2">
              {loyalty.members.map((m) => {
                const pct = m.pool > 0 ? Math.min(100, Math.round((m.used / m.pool) * 100)) : 0;
                const tierColor = m.tier === "GOLD" ? "#FFD166" : m.tier === "SILVER" ? "#A8B3C1" : "#C97B4A";
                return (
                  <div key={m.subscriptionId} className="rounded-xl border border-white/8 bg-black/20 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[12px] font-bold text-white truncate">{m.name}</span>
                        <span
                          className="text-[9px] font-black uppercase tracking-wider rounded-full px-1.5 py-0.5"
                          style={{ color: tierColor, background: `${tierColor}1f`, border: `1px solid ${tierColor}44` }}
                        >
                          {m.tier === "GOLD" ? "Oro" : m.tier === "SILVER" ? "Plata" : "Bronce"}
                        </span>
                        <span className="text-[10px] text-white/35 truncate">{m.planName ?? "Membresía"}</span>
                      </div>
                      <span className="text-[11px] font-bold text-white/70 tabular-nums">
                        {m.used}/{m.pool} B · {m.orders} orden{m.orders === 1 ? "" : "es"}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: "linear-gradient(90deg, #A855F7 0%, #E91E63 100%)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {enabled && <MissionRewardsCard businessId={businessId} />}

      {enabled && <ReferralProgramCard businessId={businessId} />}
          </div>
        </details>
      )}


      {enabled && tab === "plans" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="m-0 text-base font-black text-white">Planes de membresía</h2>
              <p className="m-0 mt-0.5 text-[12px] text-gray-400">
                Cada plan define precio, periodicidad y beneficios. Publícalo para venderlo en caja o desde la app.
              </p>
            </div>
            <span className="adm-chip">{plansLoading ? "Cargando planes…" : `${plans?.length ?? 0} planes`}</span>
          </div>
          {!plansLoading && plans?.length === 0 && (
            <div className="adm-card adm-empty">
              <Ticket className="h-7 w-7" />
              <p className="m-0 font-semibold" style={{ color: "var(--adm-text)" }}>Aún no hay planes</p>
              <p className="m-0">Crea el primero con el botón “Nuevo plan”.</p>
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2">
          {plans?.map(({ plan, versions, activeMembers }) => {
            const latest = versions[0];
            const published = plan.currentVersionId === latest?.id;
            return (
              <div key={plan.id} className="adm-card adm-card-pad space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-white">{plan.name}</h3>
                    <p className="text-xs text-white/50">{plan.description}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className={cn("text-[10px] px-2 py-1 rounded-full border", published ? "border-emerald-500/40 text-emerald-300" : "border-amber-500/40 text-amber-300")}>
                      {published ? "Publicado" : "Borrador"}
                    </span>
                    {plan.isMarketplaceVisible && (
                      <span className="text-[9px] font-black px-2 py-0.5 rounded-full border border-[#E91E63]/40 text-[#FF7DBB]">
                        MARKETPLACE
                      </span>
                    )}
                  </div>
                </div>
                {latest && (
                  <p className="text-2xl font-bold text-white">
                    ${latest.priceFiat.toLocaleString()} <span className="text-xs font-normal text-white/50">{latest.currency} · {INTERVAL_LABEL[latest.billingInterval as Interval]} · v{latest.versionNumber}</span>
                  </p>
                )}
                <ul className="text-xs text-white/60 space-y-1">
                  {((latest?.benefitRules as RuleDraft[]) ?? []).map((r, i) => (
                    <li key={i}>• {BENEFIT_LABEL[r.type]} ×{r.quotaPerCycle} / {RESET_LABEL[r.cycleResetType].toLowerCase()}{r.discountPct ? ` (${r.discountPct}%)` : ""}</li>
                  ))}
                </ul>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-white/50">{activeMembers} miembros activos</span>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setGrantPlan({ id: plan.id, name: plan.name })}>
                      <UserPlus className="w-3 h-3 mr-1" /> Otorgar
                    </Button>
                    {/* GAP 5: edición → nueva versión */}
                    {plan.currentVersionId && latest && (
                      <Button size="sm" variant="secondary"
                        onClick={() => setEditPlan({
                          planId: plan.id,
                          name: plan.name,
                          description: plan.description ?? null,
                          price: Number(latest.priceFiat ?? 0),
                          interval: latest.billingInterval as Interval,
                          coverImageUrl: plan.coverImageUrl ?? null,
                          badgeColor: plan.badgeColor ?? "#FF2D95",
                          maxMembersLimit: latest.maxMembersLimit ?? null,
                          cardNiche: plan.cardNiche ?? "other",
                          cardDetail: plan.cardDetail ?? null,
                          cardTagline: plan.cardTagline ?? null,
                          isMarketplaceVisible: plan.isMarketplaceVisible ?? false,
                          category: plan.category ?? null,
                          tags: Array.isArray(plan.tags) ? (plan.tags as string[]) : [],
                          foundingSlots: plan.foundingSlots ?? null,
                          trialDays: latest.trialDays ?? null,
                          featured: !!plan.featuredUntil && new Date(plan.featuredUntil) > new Date(),
                          rules: ((latest.benefitRules as RuleDraft[]) ?? []).map((r) => ({
                            type: r.type,
                            quotaPerCycle: String(r.quotaPerCycle ?? 1),
                            cycleResetType: (r.cycleResetType ?? "MONTHLY") as Reset,
                            discountPct: r.discountPct ?? undefined,
                            creditBalance: (r as { creditBalance?: number }).creditBalance ?? undefined,
                            targetRefId: r.targetRefId ?? null,
                          })),
                        })}
                      >
                        <Edit3 className="w-3 h-3 mr-1" /> Editar
                      </Button>
                    )}
                    {latest && !published && (
                      <Button size="sm" onClick={() => publish.mutate({ versionId: latest.id })} disabled={publish.isPending}>
                        <Send className="w-3 h-3 mr-1" /> Publicar
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          </div>
        </section>
      )}

      {enabled && tab === "members" && (
        <div className="space-y-4">
        <div className="flex justify-end">
          <Button onClick={() => { setSellOpen((v) => !v); setSellResult(""); }}><Ticket className="w-4 h-4 mr-1" /> Vender plan en caja</Button>
        </div>
        {sellOpen && (
          <div className="rounded-2xl border border-pink-500/30 bg-pink-500/5 p-4 space-y-3">
            <p className="text-sm font-bold text-white">Suscribir a un cliente (pago CASH_POS en caja)</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <select className={inputCls} value={sellPlanId} onChange={(e) => setSellPlanId(e.target.value)}>
                <option value="">Selecciona el plan publicado…</option>
                {plans?.map((p) => {
                  const v = p.versions?.find((x) => x.id === p.plan.currentVersionId);
                  return v?.isPublished ? (
                    <option key={p.plan.id} value={v.id}>{p.plan.name} — ${Number(v.priceFiat ?? 0).toFixed(2)} / {v.billingInterval}</option>
                  ) : null;
                })}
              </select>
              <input className={inputCls} placeholder="Cliente: @handle, teléfono o código numérico" value={sellQuery} onChange={(e) => { setSellQuery(e.target.value); setSellResult(""); }} />
            </div>
            {lookupCustomer.data && (
              <p className="text-sm text-white/70">Cliente: <b className="text-white">{lookupCustomer.data.name}</b>{lookupCustomer.data.phoneNumber ? ` · ${lookupCustomer.data.phoneNumber}` : ""}</p>
            )}
            {!lookupCustomer.data && sellQuery.trim().length > 2 && (
              <p className="text-sm text-white/40">Buscando cliente…</p>
            )}
            <Button disabled={!sellPlanId || !lookupCustomer.data || sellSub.isPending}
              onClick={() => lookupCustomer.data && sellSub.mutate({ planVersionId: sellPlanId, paymentProvider: "CASH_POS", targetUserId: lookupCustomer.data.id })}>
              {sellSub.isPending ? "Activando…" : "Activar membresía"}
            </Button>
            {sellResult && <p className="text-sm text-white/80">{sellResult}</p>}
          </div>
        )}
        <div className="rounded-2xl border border-white/10 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-white/5 text-white/50 text-xs">
              <tr><th className="text-left p-3">Plan</th><th className="text-left p-3">Cliente</th><th className="text-left p-3">Estado</th><th className="text-left p-3">Vence</th><th className="text-left p-3">Usos</th><th className="text-left p-3">Pago</th><th className="text-right p-3">Acciones</th></tr>
            </thead>
            <tbody>
              {members?.length === 0 && <tr><td colSpan={7} className="p-4 text-white/50">Sin miembros todavía.</td></tr>}
              {members?.map((m) => (
                <tr key={m.id} className="border-t border-white/5 text-white/80">
                  <td className="p-3">
                    {m.planName}
                    {m.membershipOrigin === "COURTESY" && <span className="ml-1.5 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-purple-500/15 text-purple-300">CORTESÍA</span>}
                    {m.membershipOrigin === "INVITATION" && <span className="ml-1.5 text-[9px] font-black px-1.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300">INVITACIÓN</span>}
                    {m.giftNote && <span className="block text-[10px] italic text-white/40">"{m.giftNote}"</span>}
                  </td>
                  <td className="p-3">
                    <span className="block text-white/85">{m.memberName}</span>
                    <span className="block text-[10px] text-white/40">{m.memberEmail ?? m.memberPhone ?? ""}</span>
                  </td>
                  <td className="p-3">{m.status}{m.cancelAtPeriodEnd ? " (cancela)" : ""}</td>
                  <td className="p-3">{m.currentPeriodEnd ? new Date(m.currentPeriodEnd).toLocaleDateString() : 'Indefinida'}</td>
                  <td className="p-3">
                    <span className="text-white/80">{m.usageCount ?? 0}</span>
                    {m.lastUsedAt && <span className="block text-[10px] text-white/40">{new Date(m.lastUsedAt).toLocaleDateString()}</span>}
                  </td>
                  <td className="p-3">{m.paymentProvider ?? "—"}</td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => setUsageFor({ id: m.id, name: m.memberName })}
                      className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-white/70 text-[10px] font-bold hover:bg-white/10 cursor-pointer mr-2"
                    >
                      Historial
                    </button>
                    {m.status === "ACTIVE" && m.membershipOrigin !== "COURTESY" && m.membershipOrigin !== "INVITATION" && (
                      memberActionId === m.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <input id={`revoke-reason-${m.id}`} className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-xs text-white !w-36" placeholder="Motivo (opcional)" />
                          <button
                            onClick={() => {
                              const el = document.getElementById(`revoke-reason-${m.id}`) as HTMLInputElement | null;
                              revokePaid.mutate({ subscriptionId: m.id, reason: el?.value || undefined });
                              setMemberActionId(null);
                            }}
                            className="text-xs font-bold text-red-300 hover:text-red-200">Confirmar</button>
                          <button onClick={() => setMemberActionId(null)} className="text-xs text-white/40">✕</button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          {/* GAP 8: renovación (extiende el periodo, notifica al miembro) */}
                          <button onClick={() => { if (!confirm("¿Renovar un periodo más (se cobra en caja)?")) return; renewPaid.mutate({ subscriptionId: m.id }); }}
                            className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold hover:bg-emerald-500/20 cursor-pointer">
                            Renovar
                          </button>
                          {/* GAP 7: revocación de pagadas */}
                          <button onClick={() => setMemberActionId(m.id)}
                            className="px-2 py-1 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-[10px] font-bold hover:bg-red-500/20 cursor-pointer">
                            Revocar
                          </button>
                        </div>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      )}


      {enabled && tab === "courtesy" && <CourtesyPanel businessId={businessId} />}

      {enabled && tab === "scanner" && <RedeemPanel businessId={businessId} />}

      {usageFor && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Historial de uso</h2>
                <p className="text-xs text-white/50">{usageFor.name}</p>
              </div>
              <button onClick={() => setUsageFor(null)}><X className="w-5 h-5 text-white/60" /></button>
            </div>
            {usageFetching ? (
              <p className="text-sm text-white/50">Cargando…</p>
            ) : (usageData?.usages?.length ?? 0) === 0 ? (
              <p className="text-sm text-white/50">Todavía no hay usos registrados.</p>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-white/40">{usageData?.total ?? 0} uso(s) registrados</p>
                {usageData?.usages?.map((u) => (
                  <div key={u.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="text-white/85 font-semibold">{u.benefitType}</p>
                      <p className="text-white/40 text-[10px] truncate">
                        {u.orderId ? `Orden ${u.orderId.slice(0, 8)}…` : "Sin orden"} · {u.branchId ?? "sucursal"}
                      </p>
                    </div>
                    <span className="text-white/40 shrink-0">
                      {new Date(u.redeemedAt).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {grantPlan && (
        <GrantPlanModal
          plan={grantPlan}
          onClose={() => setGrantPlan(null)}
        />
      )}

      {(showForm || editPlan) && (
        <PlanForm
          businessId={businessId}
          businessName={businessName}
          editPlan={editPlan}
          onClose={() => { setShowForm(false); setEditPlan(null); }}
          onDone={() => { setShowForm(false); setEditPlan(null); utils.memberships.listPlansAdmin.invalidate(); }}
        />
      )}
    </div>
  );
}

function PlanForm({ businessId, businessName, editPlan, onClose, onDone }: {
  businessId: string;
  businessName: string;
  /** GAP 5: si viene, el form edita ese plan (crea versión N+1). */
  editPlan?: {
    planId: string; name: string; description: string | null;
    price: number; interval: Interval; rules: RuleDraft[];
    coverImageUrl?: string | null; badgeColor?: string | null; maxMembersLimit?: number | null;
    cardNiche?: string | null; cardDetail?: string | null; cardTagline?: string | null;
    isMarketplaceVisible?: boolean; category?: string | null; tags?: string[];
    foundingSlots?: number | null; trialDays?: number | null; featured?: boolean;
  } | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const isEdit = !!editPlan;
  const [name, setName] = useState(editPlan?.name ?? "");
  const [description, setDescription] = useState(editPlan?.description ?? "");
  const [price, setPrice] = useState(editPlan ? String(editPlan.price) : "299");
  const [interval, setInterval_] = useState<Interval>(editPlan?.interval ?? "MONTHLY");
  const [rules, setRules] = useState<RuleDraft[]>(editPlan?.rules ?? [{ type: "INCLUDED_PRODUCT", quotaPerCycle: "1", cycleResetType: "DAILY" }]);
  const [coverImageUrl, setCoverImageUrl] = useState(editPlan?.coverImageUrl ?? "");
  const [badgeColor, setBadgeColor] = useState(editPlan?.badgeColor ?? "#FF2D95");
  const [maxMembers, setMaxMembers] = useState(editPlan?.maxMembersLimit ? String(editPlan.maxMembersLimit) : "");
  const [cardNiche, setCardNiche] = useState(editPlan?.cardNiche ?? "other");
  const [cardDetail, setCardDetail] = useState(editPlan?.cardDetail ?? "");
  const [cardTagline, setCardTagline] = useState(editPlan?.cardTagline ?? "");
  const [marketplaceVisible, setMarketplaceVisible] = useState(editPlan?.isMarketplaceVisible ?? false);
  const [category, setCategory] = useState(editPlan?.category ?? "");
  const [tags, setTags] = useState((editPlan?.tags ?? []).join(", "));
  const [foundingSlots, setFoundingSlots] = useState(editPlan?.foundingSlots ? String(editPlan.foundingSlots) : "");
  const [trialDays, setTrialDays] = useState(editPlan?.trialDays ? String(editPlan.trialDays) : "");
  const [featured, setFeatured] = useState(editPlan?.featured ?? false);
  const [uploading, setUploading] = useState(false);

  const create = trpc.memberships.createPlan.useMutation({
    onSuccess: () => { toast.success("Plan creado como borrador"); onDone(); },
    onError: (e) => toast.error(e.message),
  });
  // GAP 5: edición como nueva versión inmutable — luego se publica manualmente
  const update = trpc.memberships.updatePlan.useMutation({
    onSuccess: (v) => {
      toast.success(`Nueva versión v${v.versionNumber} creada — publícala para hacerla vigente`);
      onDone();
    },
    onError: (e) => toast.error(e.message),
  });

  const updateRule = (i: number, patch: Partial<RuleDraft>) => setRules(rules.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads/membership", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "No se pudo subir");
      setCoverImageUrl(data.url);
      toast.success("Imagen subida");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error al subir la imagen");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  // GAP 6: catálogo para el picker de platillo incluido
  const { data: menuItems } = trpc.pos.getMenuItems.useQuery({});

  const applyNiche = (niche: string) => {
    setCardNiche(niche);
    const preset = NICHE_PRESETS[niche];
    if (!preset) return;
    if (!cardDetail.trim()) setCardDetail(preset.detail.replace("{business}", businessName));
    if (!cardTagline.trim()) setCardTagline(preset.tagline);
  };

  const submitRules = () => rules.map((r) => ({
    type: r.type,
    quotaPerCycle: Math.max(1, parseInt(r.quotaPerCycle || "0", 10) || 1),
    cycleResetType: r.cycleResetType,
    ...(r.type === "INCLUDED_PRODUCT" ? { targetRefId: r.targetRefId ?? undefined } : {}),
    ...(r.type === "DISCOUNT_PCT" ? { discountPct: r.discountPct ?? 10 } : {}),
    ...(r.type === "CREDIT_BALANCE" ? { creditBalance: r.creditBalance ?? 100 } : {}),
  } as {
    type: BenefitType; quotaPerCycle: number; cycleResetType: Reset;
    targetRefId?: string; discountPct?: number; creditBalance?: number;
  }));

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">{isEdit ? `Editar plan — nueva versión` : "Nuevo plan"}</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-white/60" /></button>
        </div>
        {isEdit && (
          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
            El versionado es inmutable: guardar crea una <b>versión nueva</b> del plan (los miembros actuales conservan la suya hasta renovar). Aparecerá como "Borrador" — publícala para hacerla vigente.
          </p>
        )}
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-3">
        <input className={inputCls} placeholder="Nombre (ej. Plan Mensual)" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={inputCls} placeholder="Descripción" value={description} onChange={(e) => setDescription(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <input
            className={inputCls}
            type="text"
            inputMode="decimal"
            placeholder="Precio MXN"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 10))}
          />
          <select className={inputCls} value={interval} onChange={(e) => setInterval_(e.target.value as Interval)}>
            {(Object.keys(INTERVAL_LABEL) as Interval[]).map((k) => <option key={k} value={k}>{INTERVAL_LABEL[k]}</option>)}
          </select>
          <input
            className={cn(inputCls, "col-span-2")}
            type="text"
            inputMode="numeric"
            placeholder="Tope de miembros (vacío = ilimitado)"
            value={maxMembers}
            onChange={(e) => setMaxMembers(e.target.value.replace(/\D/g, "").slice(0, 4))}
          />
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
          <p className="text-xs text-white/50">Imagen de la tarjeta (arte del afiliado)</p>
          <div className="flex gap-2">
            <input
              className={inputCls}
              placeholder="https://… o /memberships/626/bunnyFamily.png"
              value={coverImageUrl}
              onChange={(e) => setCoverImageUrl(e.target.value)}
            />
            <label className={cn("shrink-0 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer flex items-center justify-center", uploading ? "border-white/10 text-white/40" : "border-pink-500/40 bg-pink-500/15 text-pink-200")}>
              {uploading ? "Subiendo…" : "Subir"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                disabled={uploading}
                onChange={onUpload}
              />
            </label>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] text-white/50">Paleta del template</label>
              <span className="text-[10px] text-white/35">{badgeColor.toUpperCase()}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ACCENT_PRESETS.map((p) => {
                const active = badgeColor.toLowerCase() === p.color.toLowerCase();
                return (
                  <button
                    key={p.color}
                    type="button"
                    title={p.name}
                    onClick={() => setBadgeColor(p.color)}
                    className={cn(
                      "h-7 w-7 rounded-full border-2 transition-all active:scale-95",
                      active ? "border-white scale-110" : "border-white/15 hover:border-white/40",
                    )}
                    style={{ background: p.color, boxShadow: active ? `0 0 12px ${p.color}99` : `0 0 6px ${p.color}44` }}
                  />
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <input type="color" value={badgeColor} onChange={(e) => setBadgeColor(e.target.value)} className="h-8 w-12 rounded bg-transparent cursor-pointer" />
              <input className={cn(inputCls, "!w-32")} value={badgeColor} onChange={(e) => setBadgeColor(e.target.value)} />
              <span className="text-[10px] text-white/35">Preset o color libre</span>
            </div>
          </div>
          {coverImageUrl && (
            <img src={coverImageUrl} alt="" className="h-24 w-full object-cover rounded-lg border border-white/10" />
          )}
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
          <p className="text-xs text-white/50">Diseño de la tarjeta</p>
          <div className="grid grid-cols-2 gap-2">
            <select className={inputCls} value={cardNiche} onChange={(e) => applyNiche(e.target.value)}>
              {Object.entries(NICHE_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <input
              className={inputCls}
              placeholder="Texto extra (ej. Abierto de 8 a 22)"
              value={cardDetail}
              onChange={(e) => setCardDetail(e.target.value)}
            />
          </div>
          <input
            className={inputCls}
            placeholder="Frase inferior (ej. UNA FAMILIA, MÁS BENEFICIOS)"
            value={cardTagline}
            onChange={(e) => setCardTagline(e.target.value)}
          />
          <p className="text-[10px] text-white/35">
            El icono cambia por nicho. El texto extra y la frase inferior son libres para el tenant.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-white/50">Marketplace</p>
              <p className="text-[10px] text-white/35">Visible en Descubrir y en tu página de afiliado.</p>
            </div>
            <button
              type="button"
              onClick={() => setMarketplaceVisible((v) => !v)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${marketplaceVisible ? 'bg-[#E91E63]' : 'bg-white/15'}`}
              aria-pressed={marketplaceVisible}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${marketplaceVisible ? 'left-[22px]' : 'left-0.5'}`} />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Categoría…</option>
              {Object.entries(NICHE_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <input className={inputCls} placeholder="Tags (coma)" value={tags} onChange={(e) => setTags(e.target.value)} />
            <input className={inputCls} placeholder="Lugares fundador" value={foundingSlots} onChange={(e) => setFoundingSlots(e.target.value.replace(/\D/g, '').slice(0, 5))} />
            <input className={inputCls} placeholder="Días de prueba" value={trialDays} onChange={(e) => setTrialDays(e.target.value.replace(/\D/g, '').slice(0, 2))} />
          </div>
          <label className="flex items-center gap-2 text-[11px] text-white/60">
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
            Destacar 7 días en el marketplace
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-xs text-white/50">Beneficios</p>
          {rules.map((r, i) => (
            <div key={i} className="rounded-xl border border-white/10 bg-white/5 p-2.5 space-y-2">
              <div className="grid grid-cols-[1fr_70px_1fr_auto] gap-2 items-center">
                <select className={inputCls} value={r.type} onChange={(e) => updateRule(i, { type: e.target.value as BenefitType, targetRefId: null, discountPct: undefined, creditBalance: undefined })}>
                  {(Object.keys(BENEFIT_LABEL) as BenefitType[]).map((k) => <option key={k} value={k}>{BENEFIT_LABEL[k]}</option>)}
                </select>
                <input
                  className={inputCls}
                  type="text"
                  inputMode="numeric"
                  placeholder="Cant."
                  value={r.quotaPerCycle}
                  onChange={(e) => updateRule(i, { quotaPerCycle: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                />
                <select className={inputCls} value={r.cycleResetType} onChange={(e) => updateRule(i, { cycleResetType: e.target.value as Reset })}>
                  {(Object.keys(RESET_LABEL) as Reset[]).map((k) => <option key={k} value={k}>{RESET_LABEL[k]}</option>)}
                </select>
                <button onClick={() => setRules(rules.filter((_, idx) => idx !== i))} disabled={rules.length === 1}><Trash2 className="w-4 h-4 text-white/40" /></button>
              </div>
              {/* GAP 6: campos específicos por tipo de beneficio */}
              {r.type === "INCLUDED_PRODUCT" && (
                <select
                  className={inputCls + " !text-xs"}
                  value={r.targetRefId ?? ""}
                  onChange={(e) => updateRule(i, { targetRefId: e.target.value || null })}
                >
                  <option value="">Elige el platillo incluido del menú…</option>
                  {(menuItems ?? []).map((mi: { id: string; name: string }) => (
                    <option key={mi.id} value={mi.id}>{mi.name}</option>
                  ))}
                </select>
              )}
              {r.type === "DISCOUNT_PCT" && (
                <div className="flex items-center gap-2">
                  <input
                    className={inputCls + " !text-xs"}
                    type="number" min={1} max={50}
                    placeholder="% de descuento"
                    value={r.discountPct ?? ""}
                    onChange={(e) => updateRule(i, { discountPct: Number(e.target.value.replace(/\D/g, "").slice(0, 2) || 0) || 0 })}
                  />
                  <span className="text-[11px] text-white/40">% sobre la cuenta del miembro</span>
                </div>
              )}
              {r.type === "CREDIT_BALANCE" && (
                <div className="flex items-center gap-2">
                  <input
                    className={inputCls + " !text-xs"}
                    type="number" min={20} max={5000}
                    placeholder="Saldo del ciclo"
                    value={r.creditBalance ?? ""}
                    onChange={(e) => updateRule(i, { creditBalance: Number(e.target.value.replace(/\D/g, "").slice(0, 4) || 0) || 0 })}
                  />
                  <span className="text-[11px] text-white/40">MXN que el miembro paga con su pase por ciclo</span>
                </div>
              )}
              {r.type === "INCLUDED_PRODUCT" && !r.targetRefId && (
                <p className="text-[10px] text-amber-300/80">⚠️ Elige el platillo — sin él el beneficio no es aplicable en el POS.</p>
              )}
            </div>
          ))}
          <button className="text-xs text-pink-400" onClick={() => setRules([...rules, { type: "INCLUDED_PRODUCT", quotaPerCycle: "1", cycleResetType: "MONTHLY" }])}>+ Añadir beneficio</button>
        </div>

        </div>
        <div className="space-y-2 md:sticky md:top-0 self-start">
          <p className="text-[11px] font-black uppercase tracking-wider text-white/40">Preview de la tarjeta</p>
          <MembershipCard
            preview
            data={{
              planName: name || "Nuevo plan",
              businessName,
              branchLabel: `Solo en ${businessName}`,
              validityLabel: "Vigencia Indefinida",
              membersLabel: maxMembers ? `Hasta ${maxMembers} miembros` : "Miembros ilimitados",
              transferableLabel: "Intransferible",
              tagline: cardTagline || "Una familia, más beneficios",
              niche: cardNiche,
              detail: cardDetail || undefined,
              heroImageUrl: coverImageUrl || "/rabbitty-logo.png",
              accentColor: badgeColor,
            }}
          />
          <p className="text-[10px] text-white/35 leading-snug">
            Así se verá en la app del Rabbitter. La animación y el QR se activan en pantalla completa.
          </p>
        </div>
        </div>

      <Button
          className="w-full"
          disabled={(isEdit ? update.isPending : create.isPending) || name.trim().length < 2}
          onClick={() => isEdit
            ? update.mutate({ planId: editPlan!.planId, name: name.trim(), description: description.trim() || undefined, priceFiat: Number(price) || 0, billingInterval: interval, benefitRules: submitRules(), branchesAllowed: [], coverImageUrl: coverImageUrl.trim() || null, badgeColor, maxMembersLimit: maxMembers ? Number(maxMembers) : undefined, cardNiche, cardDetail: cardDetail.trim() || null, cardTagline: cardTagline.trim() || null, isMarketplaceVisible: marketplaceVisible, category: category.trim() || null, tags: tags.split(",").map((t) => t.trim()).filter(Boolean), foundingSlots: foundingSlots ? Number(foundingSlots) : null, trialDays: trialDays ? Number(trialDays) : undefined, featured })
            : create.mutate({
                businessId,
                name: name.trim(),
                description: description.trim() || undefined,
                priceFiat: Number(price) || 0,
                currency: "MXN",
                billingInterval: interval,
                benefitRules: submitRules(),
                branchesAllowed: [],
                coverImageUrl: coverImageUrl.trim() || undefined,
                badgeColor,
                maxMembersLimit: maxMembers ? Number(maxMembers) : undefined,
                cardNiche,
                cardDetail: cardDetail.trim() || undefined,
                cardTagline: cardTagline.trim() || undefined,
                isMarketplaceVisible: marketplaceVisible,
                category: category.trim() || undefined,
                tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
                foundingSlots: foundingSlots ? Number(foundingSlots) : undefined,
                trialDays: trialDays ? Number(trialDays) : undefined,
                featured,
              })}
        >
          {isEdit ? "Guardar como nueva versión" : "Crear plan"}
        </Button>
      </div>
    </div>
  );
}

function RedeemPanel({ businessId }: { businessId: string }) {
  const [token, setToken] = useState("");
  const [subId, setSubId] = useState("");
  const [entitlementId, setEntitlementId] = useState("");
  const [branchId, setBranchId] = useState("main");
  const [showScanner, setShowScanner] = useState(false);

  const redeem = trpc.memberships.redeemAtPOS.useMutation({
    onSuccess: (r) => {
      toast.success(r.duplicate ? "Canje ya registrado" : `Canje exitoso${"remaining" in r ? ` · quedan ${r.remaining}` : ""}`);
      setToken(""); setEntitlementId("");
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-3 max-w-xl">
      <p className="text-xs text-white/50">
        Pega o <b className="text-white">escanea</b> el QR del Membership Pass del cliente. El ID del beneficio es
        opcional: si lo dejas vacío, se canjea el primero con usos disponibles del ciclo.
      </p>
      <div className="flex gap-2">
        <input className={inputCls} placeholder="Token QR" value={token} onChange={(e) => { setToken(e.target.value.trim()); setSubId(e.target.value.split(".")[0] ?? ""); }} />
        <button onClick={() => setShowScanner(true)} title="Escanear el QR del pase"
          className="shrink-0 px-3 py-2 rounded-xl bg-pink-500/20 border border-pink-500/40 text-pink-200 hover:bg-pink-500/30 cursor-pointer">
          <ScanLine className="w-4 h-4" />
        </button>
      </div>
      {showScanner && (
        <RabbitterScannerModal
          onDecoded={(decoded: string) => {
            // El pase es <subId>.<ventana>.<hmac> — el escáner lo entrega crudo
            const t = decoded.trim();
            setToken(t);
            setSubId(t.split(".")[0] ?? "");
            setShowScanner(false);
            toast.success("QR del pase leído");
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
      {subId && <p className="text-[11px] text-white/40">Membresía: {subId}</p>}
      <input className={inputCls} placeholder="ID del beneficio (opcional — vacío = primero disponible)" value={entitlementId} onChange={(e) => setEntitlementId(e.target.value.trim())} />
      <input className={inputCls} placeholder="Sucursal" value={branchId} onChange={(e) => setBranchId(e.target.value)} />
      <Button
        disabled={redeem.isPending || token.length < 10}
        onClick={() => redeem.mutate({ businessId, qrToken: token, branchId, ...(entitlementId ? { entitlementId } : {}), quantity: 1, idempotencyKey: crypto.randomUUID() })}
      >
        Canjear
      </Button>
    </div>
  );
}

function CourtesyPanel({ businessId }: { businessId: string }) {
  const utils = trpc.useUtils();
  // GAP 11: el tope lo configura God (systemSettings) — llega en la respuesta
  const { data: capData, refetch } = trpc.memberships.listCourtesies.useQuery({ businessId }, { refetchInterval: 30000 });
  const courtesies = capData?.courtesies ?? [];
  const activeCount = capData?.activeCount ?? 0;
  const courtesyCap = capData?.courtesyCap ?? 10;
  const [wizardOpen, setWizardOpen] = useState(false);
  const [targetQuery, setTargetQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [targetUserId, setTargetUserId] = useState<string | null>(null);
  const [targetName, setTargetName] = useState("");
  const [showScanner, setShowScanner] = useState(false);

  // Debounce del lookup (evita tormenta de queries mientras se escribe)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(targetQuery.trim()), 400);
    return () => clearTimeout(t);
  }, [targetQuery]);

  // Payload decodificado (QR: rabbitty://pay?to=@x / user=/phone= · neón: scanCode numérico)
  const applyDecoded = async (decoded: string) => {
    let q = decoded;
    if (q.includes("to=")) { const m = q.match(/[?&]to=([^&]+)/); if (m) q = decodeURIComponent(m[1]); }
    else if (q.includes("user=")) { const m = q.match(/[?&]user=([^&]+)/); if (m) q = decodeURIComponent(m[1]); }
    else if (q.includes("phone=")) { const m = q.match(/[?&]phone=([^&]+)/); if (m) q = decodeURIComponent(m[1]); }
    q = q.replace(/^@/, "").trim();
    setTargetQuery(q);
    setDebouncedQuery(q);
    try {
      const res = await utils.pos.lookupRabbitter.fetch({ query: q });
      if (res) { setTargetUserId(res.id); setTargetName(res.name); toast.success(`🐰 ${res.name} identificado por escaneo`); }
      else toast.error("Código leído, pero no se encontró al rabbitter");
    } catch { toast.error("No se pudo resolver el código escaneado"); }
  };
  const [duration, setDuration] = useState<0 | 3 | 6 | 12>(12);
  const [grantOrigin, setGrantOrigin] = useState<"COURTESY" | "INVITATION">("COURTESY");
  const [giftNote, setGiftNote] = useState("");
  const [rules, setRules] = useState<RuleDraft[]>([{ type: "INCLUDED_PRODUCT", quotaPerCycle: "1", cycleResetType: "MONTHLY" }]);

  const lookupCustomer = trpc.pos.lookupRabbitter.useQuery(
    { query: debouncedQuery },
    { enabled: wizardOpen && debouncedQuery.length > 0 && !targetUserId, retry: false },
  );
  const grant = trpc.memberships.grantCourtesy.useMutation({
    onSuccess: (d) => {
      toast.success(d.indefinite ? "🎁 Cortesía indefinida otorgada — el destinatario ya la tiene" : "🎁 Cortesía otorgada — el destinatario recibió la notificación");
      setWizardOpen(false); setTargetQuery(""); setTargetUserId(null); setTargetName(""); setGiftNote("");
      utils.memberships.listCourtesies.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const revoke = trpc.memberships.revokeCourtesy.useMutation({
    onSuccess: () => { toast.info("Cortesía revocada — su QR dejó de funcionar"); refetch(); },
    onError: (e) => toast.error(e.message),
  });
  const [revokingId, setRevokingId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm text-white/60">
          Membresías individuales sin pago, <b className="text-white">personalizables</b> y revocables. Tope: <b className="text-white">{activeCount}/{courtesyCap} cortesías activas</b> (configurable por God) · las <b className="text-cyan-300">Invitaciones</b> no consumen tope.
        </p>
        <Button onClick={() => setWizardOpen((v) => !v)}>
          <Gift className="w-4 h-4 mr-1" /> {wizardOpen ? "Cerrar" : "Otorgar cortesía"}
        </Button>
      </div>

      {wizardOpen && (
        <div className="rounded-2xl border border-pink-500/30 bg-pink-500/5 p-4 space-y-3">
          <p className="text-sm font-bold text-white">1 · Destinatario</p>
          <div className="flex gap-2">
            <input className={inputCls} placeholder="@handle, teléfono, código o nombre del rabbitter" value={targetQuery}
              onChange={(e) => { setTargetQuery(e.target.value); setTargetUserId(null); setTargetName(""); }} />
            <button onClick={() => setShowScanner(true)} title="Escanear su código (QR o neón)"
              className="shrink-0 px-3 py-2 rounded-xl bg-pink-500/20 border border-pink-500/40 text-pink-200 hover:bg-pink-500/30">
              <ScanLine className="w-4 h-4" />
            </button>
          </div>
          {lookupCustomer.isFetching && debouncedQuery.length > 0 && !targetUserId && (
            <p className="text-xs text-white/40 px-1">Buscando rabbitter…</p>
          )}
          {lookupCustomer.data && !targetUserId && (lookupCustomer.data as any).id ? (
            <button onClick={() => { const lk = lookupCustomer.data as any; setTargetUserId(lk.id); setTargetName(lk.name); }}
              className="w-full text-left px-3 py-2 rounded-xl bg-white/5 border border-pink-500/40 text-sm text-white hover:bg-white/10">
              🐰 {lookupCustomer.data!.name}{lookupCustomer.data!.phoneNumber ? ` · ${lookupCustomer.data!.phoneNumber}` : ""} — click para elegir
            </button>
          ) : (
            debouncedQuery.length > 0 && !lookupCustomer.isFetching && !targetUserId && (
              <p className="text-xs text-white/50 px-1">
                Sin coincidencia para "<span className="text-white/80">{debouncedQuery}</span>" — prueba @handle, teléfono, código numérico o escanea su código 📷.
              </p>
            )
          )}

          {showScanner && (
            <RabbitterScannerModal onDecoded={applyDecoded} onClose={() => setShowScanner(false)} />
          )}

          <p className="text-sm font-bold text-white pt-1">2 · Beneficios personalizados (solo para esta persona)</p>
          {rules.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_70px_1fr_auto] gap-2 items-center">
              <select className={inputCls} value={r.type} onChange={(e) => setRules(rules.map((x, idx) => idx === i ? { ...x, type: e.target.value as BenefitType } : x))}>
                {(Object.keys(BENEFIT_LABEL) as BenefitType[]).map((k) => <option key={k} value={k}>{BENEFIT_LABEL[k]}</option>)}
              </select>
              <input
                className={inputCls}
                type="text"
                inputMode="numeric"
                placeholder="Cantidad"
                value={r.quotaPerCycle}
                onChange={(e) => setRules(rules.map((x, idx) => idx === i ? { ...x, quotaPerCycle: e.target.value.replace(/\D/g, "").slice(0, 4) } : x))}
              />
              <select className={inputCls} value={r.cycleResetType} onChange={(e) => setRules(rules.map((x, idx) => idx === i ? { ...x, cycleResetType: e.target.value as Reset } : x))}>
                {(Object.keys(RESET_LABEL) as Reset[]).map((k) => <option key={k} value={k}>{RESET_LABEL[k]}</option>)}
              </select>
              <button onClick={() => setRules(rules.length > 1 ? rules.filter((_, idx) => idx !== i) : rules)}><Trash2 className="w-4 h-4 text-white/40" /></button>
            </div>
          ))}
          <button className="text-xs text-pink-400" onClick={() => setRules([...rules, { type: "INCLUDED_PRODUCT", quotaPerCycle: "1", cycleResetType: "MONTHLY" }])}>+ Añadir beneficio</button>

          <p className="text-sm font-bold text-white pt-1">3 · Tipo, duración y nota</p>
          {/* GAP 10: origen — Invitación no consume el tope */}
          <div className="flex gap-2">
            {(["COURTESY", "INVITATION"] as const).map((o) => (
              <button key={o} onClick={() => setGrantOrigin(o)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border ${grantOrigin === o ? "bg-pink-500/20 border-pink-500/50 text-white" : "border-white/10 text-white/50"}`}>
                {o === "COURTESY" ? "🎁 Cortesía (cuenta al tope)" : "✉️ Invitación (sin tope)"}
              </button>
            ))}
          </div>
          <div className="flex gap-2 flex-wrap">
            {([3, 6, 12, 0] as const).map((d) => (
              <button key={d} onClick={() => setDuration(d)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border ${duration === d ? "bg-pink-500/20 border-pink-500/50 text-white" : "border-white/10 text-white/50"}`}>
                {d === 0 ? "♾️ Indefinida (revocable)" : `${d} meses`}
              </button>
            ))}
          </div>
          <input className={inputCls} placeholder="Nota de regalo (opcional) — ej. 'Para mi hermana ☕'" value={giftNote} onChange={(e) => setGiftNote(e.target.value)} maxLength={300} />

          <Button className="w-full" disabled={!targetUserId || grant.isPending}
            onClick={() => targetUserId && grant.mutate({ businessId, targetUserId, origin: grantOrigin, benefitRules: rules.map((r) => ({ type: r.type, quotaPerCycle: Math.max(1, parseInt(r.quotaPerCycle || "0", 10) || 1), cycleResetType: r.cycleResetType, ...(r.type === "INCLUDED_PRODUCT" ? { targetRefId: r.targetRefId ?? undefined } : {}), ...(r.type === "DISCOUNT_PCT" ? { discountPct: r.discountPct ?? undefined } : {}), ...(r.type === "CREDIT_BALANCE" ? { creditBalance: r.creditBalance ?? undefined } : {}) })), durationMonths: duration, giftNote: giftNote.trim() || undefined })}>
            {grant.isPending ? "Otorgando…" : `🎁 Otorgar a ${targetName || "…"}`}
          </Button>
        </div>
      )}

      {(!courtesies || courtesies.length === 0) && <p className="text-sm text-white/50">Sin cortesías todavía. Otorga la primera con el botón de arriba.</p>}

      <div className="space-y-2">
        {courtesies?.map((c) => (
          <div key={c.id} className="rounded-2xl border border-white/10 bg-white/5 p-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <p className="text-white font-bold text-sm">🎁 {c.memberName}{c.memberUsername ? ` (@${c.memberUsername})` : ""}</p>
              <p className="text-xs text-white/50">
                {c.noExpiration ? "♾️ Indefinida" : c.currentPeriodEnd ? `Vence ${new Date(c.currentPeriodEnd).toLocaleDateString()}` : "—"}
                {" · "}{c.entitlements.length} beneficio(s)
                {c.giftNote ? ` · "${c.giftNote}"` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs px-2.5 py-1 rounded-full border ${c.status === "ACTIVE" ? "bg-green-500/15 text-green-300 border-green-500/30" : c.status === "REVOKED" ? "bg-red-500/15 text-red-300 border-red-500/30" : "bg-white/5 text-white/50 border-white/10"}`}>
                {c.status === "ACTIVE" ? "Activa" : c.status === "REVOKED" ? "Revocada" : c.status}
              </span>
              {c.status === "ACTIVE" && revokingId !== c.id && (
                <button onClick={() => setRevokingId(c.id)} className="text-xs text-red-300 hover:text-red-200 font-bold">Revocar</button>
              )}
              {revokingId === c.id && (
                <div className="flex items-center gap-1.5">
                  <input className={inputCls + " !w-40 !py-1 text-xs"} placeholder="Motivo (opcional)" id={`reason-${c.id}`} />
                  <button onClick={() => { const el = document.getElementById(`reason-${c.id}`) as HTMLInputElement | null; revoke.mutate({ subscriptionId: c.id, reason: el?.value || undefined }); setRevokingId(null); }}
                    className="text-xs font-bold text-red-300">Confirmar</button>
                  <button onClick={() => setRevokingId(null)} className="text-xs text-white/40">✕</button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GrantPlanModal({
  plan,
  onClose,
}: {
  plan: { id: string; name: string };
  onClose: () => void;
}) {
  const utils = trpc.useUtils();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Array<{ id: string; name: string }>>([]);
  const [duration, setDuration] = useState<0 | 3 | 6 | 12>(0);
  const [note, setNote] = useState("");
  const [result, setResult] = useState("");

  const lookup = trpc.pos.lookupRabbitter.useQuery(
    { query: query.trim() },
    { enabled: query.trim().length > 2, retry: false },
  );
  const grant = trpc.memberships.grantPlan.useMutation({
    onSuccess: (r) => {
      setResult(`✅ ${r.granted} otorgada(s) · ${r.skipped} omitida(s)`);
      setSelected([]);
      toast.success("Membresía(s) otorgadas");
      void utils.memberships.listMembers.invalidate();
      void utils.memberships.businessAnalytics.invalidate();
    },
    onError: (e) => setResult(`⚠️ ${e.message}`),
  });

  const add = () => {
    const u = lookup.data as { id?: string; name?: string } | null | undefined;
    if (!u?.id) return;
    const row = { id: u.id, name: u.name || "Rabbitter" };
    setSelected((prev) => (prev.some((x) => x.id === row.id) ? prev : [...prev, row]));
    setQuery("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg max-h-[88vh] space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Otorgar membresía</h2>
            <p className="text-xs text-white/50">
              {plan.name} · sin pago, para los Rabbitters que elijas.
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar"><X className="h-5 w-5 text-white/60" /></button>
        </div>

        <p className="rounded-xl border border-[#E91E63]/25 bg-[#E91E63]/10 px-3 py-2 text-[11px] text-white/65">
          Úsalo para membresías privadas o invitados. El plan puede estar despublicado del marketplace.
        </p>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
            <input
              className={cn(inputCls, "!pl-9")}
              placeholder="Buscar @handle, teléfono o código…"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setResult(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            />
          </div>
          <Button type="button" variant="secondary" onClick={add} disabled={!lookup.data}>
            <UserPlus className="mr-1 h-3.5 w-3.5" /> Agregar
          </Button>
        </div>

        {lookup.isFetching && <p className="text-[11px] text-white/40">Buscando…</p>}
        {lookup.data && !lookup.isFetching && (
          <button
            type="button"
            onClick={add}
            className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left hover:bg-white/10"
          >
            <span className="text-[12px] font-bold text-white">{(lookup.data as { name?: string }).name || "Rabbitter"}</span>
            <span className="text-[10px] text-[#FF7DBB]">Agregar</span>
          </button>
        )}

        {selected.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selected.map((u) => (
              <span key={u.id} className="inline-flex items-center gap-1 rounded-full border border-[#E91E63]/30 bg-[#E91E63]/10 px-2.5 py-1 text-[11px] text-white">
                {u.name}
                <button type="button" onClick={() => setSelected((prev) => prev.filter((x) => x.id !== u.id))} aria-label={`Quitar ${u.name}`}>
                  <X className="h-3 w-3 text-white/50" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <select className={inputCls} value={duration} onChange={(e) => setDuration(Number(e.target.value) as 0 | 3 | 6 | 12)}>
            <option value={0}>Indefinida (revocable)</option>
            <option value={3}>3 meses</option>
            <option value={6}>6 meses</option>
            <option value={12}>12 meses</option>
          </select>
          <input className={inputCls} placeholder="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        {result && <p className="text-[11px] text-white/60">{result}</p>}

        <Button
          className="w-full"
          disabled={selected.length === 0 || grant.isPending}
          onClick={() => grant.mutate({
            planId: plan.id,
            userIds: selected.map((u) => u.id),
            durationMonths: duration,
            giftNote: note.trim() || undefined,
          })}
        >
          {grant.isPending ? "Otorgando…" : `Otorgar a ${selected.length} Rabbitter${selected.length === 1 ? "" : "s"}`}
        </Button>
      </div>
    </div>
  );
}

/**
 * Programa de referidos del tenant.
 *
 * El negocio NO inventa la recompensa: elige del catálogo que definimos. Hoy solo
 * Bunz liquida automáticamente y se paga con la bóveda del comercio; por eso el
 * panel muestra la bóveda y avisa si el monto elegido no alcanza.
 */
function ReferralProgramCard({ businessId }: { businessId: string }) {
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.memberships.referralProgram.useQuery(
    { businessId },
    { enabled: Boolean(businessId), retry: false },
  );
  const save = trpc.memberships.updateReferralProgram.useMutation({
    onSuccess: () => {
      toast.success("Programa de referidos actualizado");
      void utils.memberships.referralProgram.invalidate({ businessId });
    },
    onError: (e) => toast.error(e.message),
  });

  const [isActive, setIsActive] = useState(false);
  const [rewardType, setRewardType] = useState<"BUNZ" | "NONE">("BUNZ");
  const [bunzAmount, setBunzAmount] = useState(100);
  const [monthly, setMonthly] = useState(5);
  const [total, setTotal] = useState(100);
  const [minAge, setMinAge] = useState(0);

  useEffect(() => {
    if (!data?.program) return;
    setIsActive(data.program.isActive);
    setRewardType(data.program.rewardType === "NONE" ? "NONE" : "BUNZ");
    setBunzAmount(data.program.bunzAmount);
    setMonthly(data.program.maxRewardsMonthly);
    setTotal(data.program.maxRewardsTotal);
    setMinAge(data.program.minReferredAccountAgeHours);
  }, [data?.program]);

  if (isLoading || !data) return null;

  const vault = data.program.vaultBalance ?? 0;
  const bunzOptions = Array.from(data.bunzOptions as readonly number[]);
  const short = rewardType === "BUNZ" && bunzAmount > vault;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-black text-white">Referidos</p>
          <p className="text-[11px] text-white/45">
            Recompensa para quien invita a un nuevo Rabbitter. Se paga cuando el referido se activa.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsActive((v) => !v)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${isActive ? "bg-[#E91E63]" : "bg-white/15"}`}
          aria-pressed={isActive}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${isActive ? "left-[22px]" : "left-0.5"}`} />
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Recompensa</p>
          <select
            className={inputCls}
            value={rewardType}
            onChange={(e) => setRewardType(e.target.value as "BUNZ" | "NONE")}
          >
            {data.catalog.map((opt: { type: string; label: string; available: boolean; recommended?: boolean }) => (
              <option key={opt.type} value={opt.type} disabled={!opt.available}>
                {opt.label}{opt.recommended ? " · recomendado" : ""}{opt.available ? "" : " (pronto)"}
              </option>
            ))}
          </select>
        </div>

        {rewardType === "BUNZ" && (
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Bunz por referido</p>
            <div className="flex flex-wrap gap-1.5">
              {bunzOptions.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setBunzAmount(v)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors",
                    bunzAmount === v
                      ? "border-[#E91E63] bg-[#E91E63]/20 text-white"
                      : "border-white/10 bg-white/5 text-white/60 hover:text-white",
                  )}
                >
                  {v} BZ
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">Tope / mes</span>
          <input className={inputCls} value={monthly} onChange={(e) => setMonthly(Number(e.target.value.replace(/\D/g, "").slice(0, 4)) || 0)} />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">Tope total</span>
          <input className={inputCls} value={total} onChange={(e) => setTotal(Number(e.target.value.replace(/\D/g, "").slice(0, 6)) || 0)} />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">Antigüedad mín. (h)</span>
          <input className={inputCls} value={minAge} onChange={(e) => setMinAge(Number(e.target.value.replace(/\D/g, "").slice(0, 3)) || 0)} />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-white/55">
          Bóveda: {vault.toLocaleString()} BZ
        </span>
        <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
          {data.stats.granted} premiados
        </span>
        {data.stats.pending > 0 && (
          <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-amber-300">
            {data.stats.pending} sin bóveda
          </span>
        )}
        <span className="text-white/35">· {data.stats.bunz} Bunz entregados</span>
      </div>

      {short && (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
          Tu bóveda tiene {vault} BZ y quieres dar {bunzAmount} BZ por referido. Los premios quedarán en
          <b> pendiente</b> hasta que recargues la bóveda.
        </p>
      )}

      <Button
        className="w-full"
        disabled={save.isPending}
        onClick={() =>
          save.mutate({
            businessId,
            isActive,
            rewardType,
            bunzAmount,
            maxRewardsMonthly: monthly,
            maxRewardsTotal: total,
            minReferredAccountAgeHours: minAge,
          })
        }
      >
        {save.isPending ? "Guardando…" : "Guardar programa de referidos"}
      </Button>
    </div>
  );
}

/**
 * Premios tangibles de los retos de membresía + insignias ganadas.
 * El premio lo define el negocio (upgrade, prioridad, cortesía). No emite Bunz.
 */
function MissionRewardsCard({ businessId }: { businessId: string }) {
  const utils = trpc.useUtils();
  const { data: rewards } = trpc.memberships.listMissionRewards.useQuery({ businessId });
  const { data: badges } = trpc.memberships.missionBadges.useQuery({ businessId });

  const MISSIONS = [
    { id: "VISITS_WEEK" as const, name: "Visita 3 veces esta semana", badge: "Explorador" },
    { id: "BENEFITS_MONTH" as const, name: "Usa 2 beneficios este mes", badge: "Constante" },
    { id: "RENEWAL" as const, name: "Sostén tu membresía", badge: "Veterano" },
  ];

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [badgeView, setBadgeView] = useState<"explorer" | "regular" | "veteran" | null>(null);
  const { data: badgeMembers } = trpc.memberships.missionBadgeMembers.useQuery(
    { businessId, badge: badgeView ?? "explorer" },
    { enabled: Boolean(badgeView) },
  );

  const downloadCsv = () => {
    if (!badgeView || !badgeMembers?.members?.length) return;
    const rows = [
      ["socio", "progreso", "meta", "cumplido"],
      ...badgeMembers.members.map((m) => [m.name, String(m.progress), String(m.target), m.achieved ? "si" : "no"]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `insignia-${badgeView}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const r of rewards ?? []) next[r.missionId] = r.label;
    setDrafts(next);
  }, [rewards]);

  const save = trpc.memberships.setMissionReward.useMutation({
    onSuccess: () => {
      toast.success("Premio guardado");
      utils.memberships.listMissionRewards.invalidate({ businessId });
      utils.memberships.missionBadges.invalidate({ businessId });
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-5 space-y-4">
      <div>
        <h2 className="text-sm font-bold text-white m-0">Retos de membresía</h2>
        <p className="text-[11px] text-white/45 m-0 mt-0.5">
          Elige el premio tangible de cada reto. Los clientes lo ven en Gamificación; no emite Bunz.
        </p>
      </div>

      <div className="space-y-2">
        {MISSIONS.map((m) => (
          <div key={m.id} className="rounded-xl border border-white/10 bg-black/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="m-0 text-[12.5px] font-bold text-white truncate">{m.name}</p>
                <p className="m-0 mt-0.5 text-[10.5px] text-white/40">Insignia: {m.badge}</p>
              </div>
              <div className="flex items-center gap-2 flex-1 justify-end">
                <input
                  value={drafts[m.id] ?? ""}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  placeholder="Premio (ej. Upgrade de tamaño)"
                  className="w-full max-w-64 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-[11.5px] text-white outline-none"
                />
                <button
                  type="button"
                  disabled={save.isPending || !(drafts[m.id] ?? "").trim()}
                  onClick={() => save.mutate({ businessId, missionId: m.id, label: (drafts[m.id] ?? "").trim() })}
                  className="shrink-0 rounded-lg bg-[#E91E63] px-3 py-1.5 text-[11px] font-black text-white disabled:opacity-40"
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/50">
        <span className="font-bold uppercase tracking-wider text-white/35">Insignias otorgadas</span>
        {([
          ["explorer", "Explorador", badges?.explorer ?? 0, "#22D3EE"] as const,
          ["regular", "Constante", badges?.regular ?? 0, "#A855F7"] as const,
          ["veteran", "Veterano", badges?.veteran ?? 0, "#FFD166"] as const,
        ]).map(([id, label, count, color]) => (
          <button
            key={id}
            type="button"
            onClick={() => setBadgeView(badgeView === id ? null : id)}
            className="rounded-full px-2 py-0.5 active:scale-95"
            style={{
              color,
              background: badgeView === id ? `${color}2e` : `${color}1f`,
              border: `1px solid ${color}${badgeView === id ? "88" : "55"}`,
            }}
          >
            {label} {count}
          </button>
        ))}
        <span className="ml-1">de {badges?.members ?? 0} socios activos</span>
      </div>

      {badgeView && (
        <div className="rounded-xl border border-white/10 bg-black/20 p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="m-0 text-[11px] font-bold text-white/70">
              {badgeView === "explorer" ? "Explorador · 3 visitas/semana" : badgeView === "regular" ? "Constante · 2 beneficios/mes" : "Veterano · 2 renovaciones"}
            </p>
            <button type="button" onClick={downloadCsv} className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-black text-white/70 hover:text-white">
              Descargar CSV
            </button>
          </div>
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {(badgeMembers?.members ?? []).map((m) => (
              <div key={m.name} className="flex items-center justify-between rounded-lg px-2 py-1 text-[11px]">
                <span className={m.achieved ? "text-white" : "text-white/45"}>{m.name}</span>
                <span className={m.achieved ? "font-black text-emerald-300" : "text-white/35"}>
                  {m.progress}/{m.target}{m.achieved ? " ✓" : ""}
                </span>
              </div>
            ))}
            {(badgeMembers?.members ?? []).length === 0 && <p className="m-0 px-2 py-1 text-[11px] text-white/35">Sin socios todavía</p>}
          </div>
        </div>
      )}
    </section>
  );
}

"use client";

import Link from "next/link";
import { trpc } from "../../../lib/trpc-client";
import { Button, cn, toast } from "@rabbitty/ui";
import { Award, Users, Flame, Percent, Sparkles, Droplet, ArrowUpRight, Zap, Target, Hexagon, X, Plus } from "lucide-react";
import { useState, useEffect } from "react";
import { useGodAdmin } from "../../../lib/use-god-admin";

const LEVEL_ICONS: Record<string, { emoji: string, color: string, glow: string }> = {
  "1": { emoji: "🥚", color: "from-gray-500 to-gray-400", glow: "shadow-[0_0_30px_rgba(156,163,175,0.4)]" },
  "2": { emoji: "🐣", color: "from-yellow-500 to-amber-400", glow: "shadow-[0_0_30px_rgba(245,158,11,0.4)]" },
  "3": { emoji: "🐰", color: "from-pink-500 to-rose-400", glow: "shadow-[0_0_30px_rgba(244,63,94,0.4)]" },
  "4": { emoji: "🦊", color: "from-orange-600 to-orange-400", glow: "shadow-[0_0_30px_rgba(249,115,22,0.4)]" },
  "5": { emoji: "🦅", color: "from-blue-600 to-cyan-400", glow: "shadow-[0_0_30px_rgba(6,182,212,0.4)]" },
  "6": { emoji: "🐉", color: "from-purple-600 to-indigo-400", glow: "shadow-[0_0_30px_rgba(139,92,246,0.5)]" },
  "lvl_1": { emoji: "🥚", color: "from-gray-500 to-gray-400", glow: "shadow-[0_0_30px_rgba(156,163,175,0.4)]" },
  "lvl_2": { emoji: "🐣", color: "from-yellow-500 to-amber-400", glow: "shadow-[0_0_30px_rgba(245,158,11,0.4)]" },
  "lvl_3": { emoji: "🐰", color: "from-pink-500 to-rose-400", glow: "shadow-[0_0_30px_rgba(244,63,94,0.4)]" },
  "lvl_4": { emoji: "🦊", color: "from-orange-600 to-orange-400", glow: "shadow-[0_0_30px_rgba(249,115,22,0.4)]" },
  "l1": { emoji: "🥚", color: "from-gray-500 to-gray-400", glow: "shadow-[0_0_30px_rgba(156,163,175,0.4)]" },
  "l2": { emoji: "🐣", color: "from-yellow-500 to-amber-400", glow: "shadow-[0_0_30px_rgba(245,158,11,0.4)]" },
  "l3": { emoji: "🐰", color: "from-pink-500 to-rose-400", glow: "shadow-[0_0_30px_rgba(244,63,94,0.4)]" },
  "l4": { emoji: "🦊", color: "from-orange-600 to-orange-400", glow: "shadow-[0_0_30px_rgba(249,115,22,0.4)]" },
};

const DEFAULT_LEVEL_ICON = { emoji: "🐰", color: "from-pink-500 to-rose-400", glow: "shadow-[0_0_30px_rgba(244,63,94,0.4)]" };

function getLevelIcon(id?: string | null) {
  if (!id) return DEFAULT_LEVEL_ICON;
  const match = LEVEL_ICONS[id] || LEVEL_ICONS[id.replace(/\D/g, "")];
  return match || DEFAULT_LEVEL_ICON;
}

interface DynamicRule {
  id: string;
  name: string;
  type: "MULTIPLIER" | "BONUS_FIXED" | "PERCENTAGE_BOOST";
  value: number;
  active: boolean;
}

export default function LoyaltyPage() {
  const utils = trpc.useUtils();
  const { isGod, impersonating } = useGodAdmin();
  // Estadísticas globales y tesorería son solo God Admin (y no en impersonación).
  const canSeeGlobal = isGod && !impersonating;
  const { data } = trpc.admin.getLoyaltyStats.useQuery(undefined, { retry: false, enabled: canSeeGlobal });
  const { data: restaurants } = trpc.admin.getRestaurants.useQuery(undefined, { retry: false });
  const { data: treasuryWelcome } = trpc.admin.getTreasuryWelcomeStatus.useQuery(undefined, {
    retry: false,
    enabled: canSeeGlobal,
  });
  // Niveles reales accesibles para cualquier tenant (sin conteos globales).
  const { data: dbLevels } = trpc.loyalty.getLevels.useQuery(undefined, { retry: false });
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [settleMode, setSettleMode] = useState<"FROM_AVAILABLE_FEES" | "FULL_BALANCE_RESET">("FROM_AVAILABLE_FEES");
  const [capDraft, setCapDraft] = useState<{ default: string; overrides: Record<string, string> }>({ default: "200", overrides: {} });

  useEffect(() => {
    if (!treasuryWelcome?.capConfig) return;
    setCapDraft({
      default: String(treasuryWelcome.capConfig.default ?? 200),
      overrides: Object.fromEntries(
        (treasuryWelcome.perBusinessMonthlyUsage || []).map(
          (b) => [b.businessId, String(treasuryWelcome.capConfig?.overrides?.[b.businessId] ?? "")]
        )
      ),
    });
  }, [treasuryWelcome]);

  const saveCapMutation = trpc.admin.setWelcomeCapSettings.useMutation({
    onSuccess: () => {
      utils.admin.getTreasuryWelcomeStatus.invalidate();
      toast.success("🎯 Tope mensual por afiliado actualizado");
    },
    onError: (err) => {
      toast.error(err.message || "Error al guardar el tope mensual");
    },
  });

  const handleSaveCap = () => {
    const overrides: Record<string, number> = {};
    for (const [bizId, raw] of Object.entries(capDraft.overrides)) {
      if (raw === "") continue;
      const n = Math.round(Number(raw));
      if (Number.isFinite(n) && n > 0) overrides[bizId] = n;
    }
    saveCapMutation.mutate({ default: Math.round(Number(capDraft.default) || 0), overrides });
  };

  const settleTreasuryMutation = trpc.admin.settleTreasuryWelcomeDebt.useMutation({
    onSuccess: (res) => {
      utils.admin.getTreasuryWelcomeStatus.invalidate();
      setIsSettleModalOpen(false);
      toast.success(`Tesorería puesta al corriente por +${res.settledAmount.toLocaleString()} Bunz`);
    },
    onError: (err) => {
      toast.error(err.message || "Error al liquidar saldo negativo de tesorería");
    },
  });
  const updateRewardRate = trpc.admin.updateRestaurant.useMutation({
    onSuccess: () => {
      utils.admin.getRestaurants.invalidate();
      toast.success(`Cashback actualizado a ${rewardPercentage}%`);
    }
  });

  const [rewardPercentage, setRewardPercentage] = useState<number>(10);
  const [simulatedTicket, setSimulatedTicket] = useState<number>(500);
  const [activeLevelId, setActiveLevelId] = useState<string>("");

  // Reglas del simulador: solo viven en esta pantalla (no se persisten).
  const [dynamicRules, setDynamicRules] = useState<DynamicRule[]>([]);

  const [isCreateRuleOpen, setIsCreateRuleOpen] = useState(false);
  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleType, setNewRuleType] = useState<"MULTIPLIER" | "BONUS_FIXED" | "PERCENTAGE_BOOST">("MULTIPLIER");
  const [newRuleValue, setNewRuleValue] = useState<number>(1.5);

  const toggleRule = (id: string) => {
    setDynamicRules(prev => prev.map(r => r.id === id ? { ...r, active: !r.active } : r));
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleName.trim()) {
      toast.error("Ingresa un nombre para la regla");
      return;
    }
    const newRule: DynamicRule = {
      id: "rule_" + Date.now(),
      name: newRuleName.trim(),
      type: newRuleType,
      value: Number(newRuleValue) || 1,
      active: true,
    };
    setDynamicRules(prev => [...prev, newRule]);
    setIsCreateRuleOpen(false);
    setNewRuleName("");
    setNewRuleValue(1.5);
    toast.success(`Regla "${newRule.name}" agregada al simulador (no guardada).`);
  };

  useEffect(() => {
    if (restaurants && restaurants.length > 0) {
      const currentRate = restaurants[0].defaultRewardRate;
      if (typeof currentRate === "number" && currentRate > 0) {
        setRewardPercentage(Math.round(currentRate < 1 ? currentRate * 100 : currentRate));
      } else {
        setRewardPercentage(10);
      }
    }
  }, [restaurants]);

  const totalUsers = data?.totalUsers;
  const totalBunzEarned = data?.totalBunzEarned;

  // Niveles reales: con conteo por nivel solo para God; para tenant, catálogo real sin conteos.
  const rawLevels = data?.levels?.length
    ? data.levels
    : (dbLevels ?? []).map((l) => ({
        id: l.id,
        name: l.name,
        requiredHops: l.requiredHops,
        bunzMultiplier: l.bunzMultiplier,
        userCount: 0,
      }));

  // Limpiar niveles únicos para evitar dobles botones idénticos
  const seenNames = new Set<string>();
  const levels = rawLevels.filter(lvl => {
    if (seenNames.has(lvl.name)) return false;
    seenNames.add(lvl.name);
    return true;
  });

  // Asegurar selección inicial válida
  useEffect(() => {
    if (levels.length > 0 && (!activeLevelId || !levels.some(l => l.id === activeLevelId))) {
      setActiveLevelId(levels[0].id);
    }
  }, [levels, activeLevelId]);

  const activeLevel = levels.find(l => l.id === activeLevelId) || levels[0] || {
    id: "base",
    name: "Nivel base",
    requiredHops: 0,
    bunzMultiplier: 1.0,
    userCount: 0,
  };

  // Cálculo en vivo del simulador incorporando Reglas Dinámicas activas
  const activeMultiplierRule = dynamicRules.find(r => r.active && r.type === "MULTIPLIER");
  const activeBoostRule = dynamicRules.find(r => r.active && r.type === "PERCENTAGE_BOOST");
  const activeFixedRules = dynamicRules.filter(r => r.active && r.type === "BONUS_FIXED");

  const effectiveCashbackRate = rewardPercentage + (activeBoostRule?.value || 0);
  const ruleMultiplier = activeMultiplierRule ? activeMultiplierRule.value : 1.0;
  const fixedBonusBunz = activeFixedRules.reduce((acc, r) => acc + r.value, 0);

  const baseCalculatedBunz = Math.round(
    simulatedTicket * (effectiveCashbackRate / 100) * (activeLevel.bunzMultiplier ?? 1.0) * ruleMultiplier
  );
  const calculatedBunz = baseCalculatedBunz + fixedBonusBunz;

  const handleSaveRewardRate = () => {
    if (!restaurants || restaurants.length === 0) return;
    updateRewardRate.mutate({
      id: restaurants[0].id,
      defaultRewardRate: rewardPercentage,
    });
  };

  return (
    <div className="adm-page pb-10">
      
      {/* Header unificado */}
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <Sparkles className="h-3.5 w-3.5" /> Lealtad
          </span>
          <h1>Lealtad Bunz</h1>
          <p>Sistema de recompensas para tus clientes. Ajusta la tasa de emisión y entiende el crecimiento de tu comunidad.</p>
        </div>
        <div className="adm-hero-side">
          {canSeeGlobal ? (
            <>
              <div className="adm-mini-stat" style={{ minWidth: 150 }}>
                <span>Total usuarios</span>
                <strong className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-indigo-400" />
                  {totalUsers == null ? "—" : totalUsers.toLocaleString()}
                </strong>
              </div>
              <div className="adm-mini-stat" style={{ minWidth: 150 }}>
                <span>Bunz emitidos</span>
                <strong className="flex items-center gap-2">
                  <Hexagon className="h-4 w-4 text-pink-400" />
                  {totalBunzEarned == null ? "—" : totalBunzEarned.toLocaleString()}
                </strong>
              </div>
            </>
          ) : (
            <>
              <div className="adm-mini-stat" style={{ minWidth: 150 }}>
                <span>Cashback actual</span>
                <strong className="flex items-center gap-2">
                  <Percent className="h-4 w-4 text-pink-400" /> {rewardPercentage}%
                </strong>
              </div>
              <div className="adm-mini-stat" style={{ minWidth: 150 }}>
                <span>Niveles configurados</span>
                <strong className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-indigo-400" /> {levels.length}
                </strong>
              </div>
            </>
          )}
        </div>
      </section>

      {/* ── God Admin: Tesorería Rabbitty & Split Triangular de Bienvenida ── */}
      {canSeeGlobal && treasuryWelcome && (
        <div className="adm-card adm-card-pad space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-pink-500/15 text-pink-400 border border-pink-500/30">
                  🏦 Tesorería God Admin · Split Triangular (60% Afiliado / 40% Rabbitty)
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Base Homologada: 25 Bunz / Nicho
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white m-0">
                Control de Saldo en Negativo por Bonos de Bienvenida QR
              </h2>
              <p className="text-[13px] text-gray-400 m-0">
                Cada vez que un usuario nuevo reclama sus +25 Bunz de bienvenida desde un QR de mesa, el paquete del Afiliado aporta <strong>15 Bunz (60%)</strong> y la Tesorería de Rabbitty adelanta <strong>10 Bunz (40%)</strong> en negativo. Tú decides manualmente cuándo ponerte al corriente.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:w-[330px] shrink-0 gap-3 w-full">
              <div className="adm-mini-stat" style={{ borderColor: "rgba(244,63,94,0.3)" }}>
                <span>Saldo en negativo (deuda split)</span>
                <strong className={cn(treasuryWelcome.netOutstandingDebt > 0 ? "text-rose-400" : "text-emerald-400")}>
                  {treasuryWelcome.netOutstandingDebt > 0 ? `${treasuryWelcome.netNegativeBalance.toLocaleString()} Bunz` : "0 Bunz ✓"}
                </strong>
                <small style={{ color: "var(--adm-text-3)" }}>{treasuryWelcome.welcomeBonusesCount} bonos co-financiados</small>
              </div>

              <div className="adm-mini-stat" style={{ borderColor: "rgba(6,182,212,0.3)" }}>
                <span>Disponible en tesorería (fees)</span>
                <strong className="text-cyan-400">+{treasuryWelcome.availableSurplusForSettlement.toLocaleString()} Bunz</strong>
                <small style={{ color: "var(--adm-text-3)" }}>Histórico recaudado: {treasuryWelcome.totalFeeIncome.toLocaleString()} Bunz</small>
              </div>

              <button
                type="button"
                disabled={treasuryWelcome.netOutstandingDebt <= 0}
                onClick={() => {
                  setSettleMode(
                    treasuryWelcome.availableSurplusForSettlement >= treasuryWelcome.netOutstandingDebt
                      ? "FROM_AVAILABLE_FEES"
                      : "FULL_BALANCE_RESET"
                  );
                  setIsSettleModalOpen(true);
                }}
                className={cn(
                  "adm-btn sm:col-span-2 justify-center",
                  treasuryWelcome.netOutstandingDebt > 0 ? "is-primary" : "opacity-60 cursor-not-allowed"
                )}
                style={{ height: 42 }}
              >
                {treasuryWelcome.netOutstandingDebt > 0
                  ? `⚡ Poner al Corriente (${treasuryWelcome.netOutstandingDebt.toLocaleString()} Bunz)`
                  : "✅ Tesorería al Corriente"}
              </button>
            </div>
          </div>

          {/* ── Tope Mensual por Afiliado (dinámico) ── */}
          {treasuryWelcome.capConfig && (
            <div className="rounded-xl border p-4 space-y-3" style={{ borderColor: "rgba(56,189,248,0.28)", background: "var(--adm-surface-2)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-black text-white uppercase tracking-wider">
                  🎯 Tope Mensual por Afiliado (Bunz fondeados por el local)
                </h4>
                <span className="text-[11px] text-gray-500">
                  Al agotarse el tope, Tesorería subsidia el resto del bono (en negativo)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Default
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={capDraft.default}
                  onChange={(e) => setCapDraft({ ...capDraft, default: e.target.value })}
                  className="w-28 px-3 py-2 rounded-xl bg-gray-950 border border-gray-700 text-white font-black text-sm focus:border-sky-500 outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveCap}
                  disabled={saveCapMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-linear-to-r from-sky-600 to-indigo-500 text-white font-black text-xs hover:scale-[1.02] cursor-pointer disabled:opacity-50"
                >
                  {saveCapMutation.isPending ? "Guardando..." : "💾 Guardar Tope"}
                </button>
              </div>
              {(treasuryWelcome.perBusinessMonthlyUsage || []).length > 0 && (
                <div className="space-y-2">
                  {treasuryWelcome.perBusinessMonthlyUsage.map((b) => (
                    <div key={b.businessId} className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-white/5 border border-white/10">
                      <div className="min-w-0">
                        <p className="text-[12px] font-black text-gray-200 truncate">{b.businessName}</p>
                        <p className={cn("text-[10px] font-bold", b.used >= b.cap ? "text-rose-400" : "text-gray-500")}>
                          Este mes: {b.used}/{b.cap} Bunz{b.used >= b.cap ? " · tope alcanzado → Tesorería subsidia" : ""}
                        </p>
                      </div>
                      <input
                        type="number"
                        min={0}
                        placeholder={String(b.cap)}
                        value={capDraft.overrides[b.businessId] ?? ""}
                        onChange={(e) => setCapDraft({ ...capDraft, overrides: { ...capDraft.overrides, [b.businessId]: e.target.value } })}
                        className="w-20 px-2.5 py-1.5 rounded-lg bg-gray-950 border border-gray-700 text-white font-black text-xs focus:border-sky-500 outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {isSettleModalOpen && (
            <div className="mt-6 p-6 rounded-2xl bg-black/70 border border-pink-500/40 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-lg font-black text-white">
                  🛡️ Confirmar Liquidación Manual de Saldo en Negativo ({treasuryWelcome.netOutstandingDebt.toLocaleString()} Bunz)
                </h4>
                <button
                  type="button"
                  onClick={() => setIsSettleModalOpen(false)}
                  className="text-gray-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="text-sm text-gray-300">
                Selecciona cómo deseas saldar los <strong>{treasuryWelcome.netOutstandingDebt.toLocaleString()} Bunz</strong> acumulados en negativo por el Split de Bienvenida:
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setSettleMode("FROM_AVAILABLE_FEES")}
                  className={cn(
                    "p-4 rounded-xl border text-left transition-all",
                    settleMode === "FROM_AVAILABLE_FEES"
                      ? "border-cyan-400 bg-cyan-500/10 text-white"
                      : "border-white/10 bg-white/5 text-gray-400"
                  )}
                >
                  <p className="font-black text-sm">Descontar de Comisiones en Tesorería</p>
                  <p className="text-xs text-gray-400 mt-1">
                    Usa el superávit acumulado de fees (+{treasuryWelcome.availableSurplusForSettlement.toLocaleString()} Bunz disponibles).
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setSettleMode("FULL_BALANCE_RESET")}
                  className={cn(
                    "p-4 rounded-xl border text-left transition-all",
                    settleMode === "FULL_BALANCE_RESET"
                      ? "border-emerald-400 bg-emerald-500/10 text-white"
                      : "border-white/10 bg-white/5 text-gray-400"
                  )}
                >
                  <p className="font-black text-sm">Respaldo Directo de Reserva Admin</p>
                  <p className="text-xs text-gray-400 mt-1">
                    Pone el contador en 0 Bunz respaldado directamente por la reserva de Rabbitty.
                  </p>
                </button>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSettleModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-white/15 text-sm font-bold text-gray-300 hover:bg-white/5"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={settleTreasuryMutation.isPending}
                  onClick={() =>
                    settleTreasuryMutation.mutate({
                      amountToSettle: treasuryWelcome.netOutstandingDebt,
                      mode: settleMode,
                    })
                  }
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm transition-all"
                >
                  {settleTreasuryMutation.isPending ? "Liquidando..." : "✓ Confirmar y Poner al Corriente"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,330px)_minmax(0,1fr)] items-start">
        
        {/* ── Left Column: Config & Gamification Engine ── */}
        <div className="space-y-4">
          
          {/* Base Cashback Configurator */}
          <div className="adm-card adm-card-pad relative overflow-hidden">
            <div className="flex items-center gap-3 mb-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-500/15 text-pink-400 border border-pink-500/25">
                <Percent className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-black text-white m-0">Cashback base</h3>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-gray-400 font-bold">Porcentaje Global</span>
                <span className="text-3xl font-black text-white">{rewardPercentage}%</span>
              </div>
              <input
                type="range" min="1" max="50" step="1"
                value={rewardPercentage}
                onChange={(e) => setRewardPercentage(Number(e.target.value))}
                className="w-full accent-pink-500 h-2 bg-white/10 rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs font-bold text-gray-600">
                <span>1% (Tacaño)</span>
                <span>25% (Equilibrado)</span>
                <span>50% (Agresivo)</span>
              </div>

              <button 
                onClick={handleSaveRewardRate}
                className="adm-btn is-primary w-full justify-center" style={{ height: 42 }}
              >
                Guardar Configuración
              </button>
            </div>
          </div>

          {/* Special Rules Cards */}
          <div className="adm-card adm-card-pad">
            <div className="flex items-center justify-between mb-4 gap-2">
              <h3 className="text-base font-black text-white flex items-center gap-2 m-0">
                <Zap className="h-5 w-5 text-yellow-400" /> Reglas del simulador
              </h3>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/5 text-gray-400 border border-white/10">
                Solo simulación
              </span>
            </div>
            <p className="m-0 mb-4 text-[11.5px] leading-relaxed" style={{ color: "var(--adm-text-3)" }}>
              Herramienta de simulación: estas reglas no se guardan ni afectan cobros reales. Para campañas
              reales usa{" "}
              <Link href="/marketing/campaigns" className="font-bold text-pink-300 underline">
                Marketing → Campañas
              </Link>
              .
            </p>
            
            <div className="space-y-4">
              {dynamicRules.length === 0 && (
                <p className="m-0 text-[12px]" style={{ color: "var(--adm-text-3)" }}>
                  Sin reglas añadidas al simulador.
                </p>
              )}
              {dynamicRules.map((rule) => (
                <div 
                  key={rule.id}
                  onClick={() => toggleRule(rule.id)}
                  className={cn(
                    "group relative overflow-hidden rounded-2xl border p-4 transition-all cursor-pointer",
                    rule.active 
                      ? "border-pink-500/40 bg-pink-500/5 shadow-[0_0_15px_rgba(236,72,153,0.15)]" 
                      : "border-white/5 bg-black/40 opacity-60 hover:opacity-100 hover:border-white/20"
                  )}
                >
                  <div className="relative z-10 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white flex items-center gap-2">
                        {rule.name}
                        {rule.active && (
                          <span className="text-[10px] font-black tracking-wider uppercase px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-400 border border-pink-500/30">
                            Activo
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-400 mt-1">
                        {rule.type === "MULTIPLIER" && `Multiplicador x${rule.value} en Bunz`}
                        {rule.type === "BONUS_FIXED" && `+${rule.value} Bunz fijos de bono`}
                        {rule.type === "PERCENTAGE_BOOST" && `+${rule.value}% de cashback extra`}
                      </div>
                    </div>
                    <div className={cn(
                      "h-3.5 w-3.5 rounded-full transition-all shrink-0",
                      rule.active 
                        ? "bg-pink-500 shadow-[0_0_12px_#ec4899]" 
                        : "bg-gray-600 border border-gray-500"
                    )} />
                  </div>
                </div>
              ))}
              
              <button 
                onClick={() => setIsCreateRuleOpen(true)}
                className="w-full rounded-xl border border-dashed border-white/20 py-3 text-sm font-bold text-gray-400 hover:text-white hover:border-pink-500/50 hover:bg-pink-500/10 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                + Agregar regla al simulador
              </button>
            </div>
          </div>

        </div>

        {/* ── Right Column: Gamification Sandbox ── */}
        <div className="flex flex-col gap-4 min-w-0">
          
          {/* Level Showcase Sandbox */}
          <div className="adm-card adm-card-pad relative flex flex-col overflow-hidden min-w-0">
            
            <div className="flex flex-wrap justify-between items-end gap-4 mb-6 lg:mb-10 z-10 relative">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-white m-0">Simulador de recompensas</h2>
                <p className="text-gray-400 font-medium mt-1">Descubre cuánto gana cada nivel de usuario.</p>
              </div>
              
              <div className="flex bg-black/50 p-1 rounded-2xl border border-white/5">
                {levels.map(l => (
                  <button 
                    key={l.id}
                    onClick={() => setActiveLevelId(l.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all",
                      activeLevelId === l.id ? "bg-white/10 text-white" : "text-gray-500 hover:text-gray-300"
                    )}
                  >
                    <span>{getLevelIcon(l.id).emoji}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Showcase Stage */}
            <div className="flex-1 flex items-center justify-center relative z-10">
              
              {/* Dynamic Aura */}
              <div className={cn("absolute w-100 h-100 rounded-full blur-[100px] opacity-20 transition-all duration-1000", `bg-linear-to-br ${getLevelIcon(activeLevel.id).color}`)} />

              <div className="flex w-full flex-col md:flex-row items-center justify-between gap-6 lg:gap-10 px-1 lg:px-6">
                
                {/* 3D Badge Simulation */}
                <div className={cn(
                  "relative flex h-44 w-44 sm:h-56 sm:w-56 lg:h-64 lg:w-64 shrink-0 flex-col items-center justify-center rounded-[2rem] lg:rounded-[3rem] bg-linear-to-br border border-white/20 transition-all duration-500",
                  getLevelIcon(activeLevel.id).color,
                  getLevelIcon(activeLevel.id).glow
                )}>
                  <div className="absolute inset-0 rounded-[3rem] bg-black/40 backdrop-blur-sm" />
                  <span className="relative z-10 text-[4.5rem] sm:text-[5rem] lg:text-[6rem] drop-shadow-2xl mb-2">{getLevelIcon(activeLevel.id).emoji}</span>
                  <span className="relative z-10 max-w-full px-2 text-center text-sm sm:text-lg lg:text-xl font-black text-white uppercase tracking-[0.04em] leading-tight break-words">{activeLevel.name}</span>
                  <div className="relative z-10 mt-2 rounded-full bg-black/50 px-3 py-1 text-xs font-bold text-white border border-white/10">
                    Nivel {activeLevel.id}
                  </div>
                </div>

                {/* Calculation Screen */}
                <div className="flex-1 min-w-0 w-full space-y-6 lg:space-y-8">
                  
                  <div className="space-y-3">
                    <label className="text-sm font-bold text-gray-400 uppercase tracking-widest">Si un cliente de este nivel gasta:</label>
                    <div className="flex items-center gap-3 bg-black/40 border border-white/5 rounded-2xl p-2 px-4 sm:px-6 min-w-0">
                      <span className="text-2xl sm:text-3xl font-black text-gray-500 shrink-0">$</span>
                      <input
                        type="number"
                        value={simulatedTicket}
                        onChange={(e) => setSimulatedTicket(Number(e.target.value))}
                        className="w-full min-w-0 bg-transparent text-3xl sm:text-4xl lg:text-5xl font-black text-white py-3 lg:py-4 focus:outline-none"
                      />
                    </div>
                  </div>

                  <ArrowUpRight className="h-10 w-10 text-gray-700 mx-auto" />

                  <div className="rounded-2xl bg-black/40 border border-white/10 p-4 sm:p-6 relative overflow-hidden min-w-0">
                    <div className="absolute top-0 right-0 p-4 opacity-10">
                      <Hexagon className="h-32 w-32" />
                    </div>
                    <div className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Ellos reciben (cashback)</div>
                    <div className="flex flex-wrap items-end gap-2 relative z-10 min-w-0">
                      <span className="text-4xl sm:text-5xl lg:text-6xl font-black text-pink-500 leading-none tracking-tight break-all">
                        {calculatedBunz}
                      </span>
                      <span className="text-lg font-bold text-pink-400 mb-1 flex items-center gap-1.5">
                        <Hexagon className="h-5 w-5 fill-pink-500/20" /> Bunz
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <span className="rounded-lg bg-white/5 px-2.5 py-1 text-xs font-bold text-gray-300 border border-white/5">
                        Base: {rewardPercentage}% {activeBoostRule && `(+${activeBoostRule.value}% ${activeBoostRule.name})`}
                      </span>
                      <span className="rounded-lg bg-pink-500/20 px-2.5 py-1 text-xs font-bold text-pink-400 border border-pink-500/20">
                        Multiplicador Nivel: {activeLevel.bunzMultiplier}x
                      </span>
                      {activeMultiplierRule && (
                        <span className="rounded-lg bg-indigo-500/20 px-2.5 py-1 text-xs font-bold text-indigo-400 border border-indigo-500/20 flex items-center gap-1">
                          <Zap size={12} /> {activeMultiplierRule.name} (x{activeMultiplierRule.value})
                        </span>
                      )}
                      {fixedBonusBunz > 0 && (
                        <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                          <Sparkles size={12} /> Bono Fijo: +{fixedBonusBunz} Bunz
                        </span>
                      )}
                    </div>
                  </div>

                </div>
              </div>
            </div>
          </div>

          {/* User Distribution Bar (conteos globales solo God) */}
          {canSeeGlobal && (
          <div className="adm-card adm-card-pad">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
              <h3 className="text-base font-black text-white m-0">Distribución de usuarios por nivel</h3>
              <div className="text-sm font-bold text-gray-400">Total: {totalUsers == null ? "—" : totalUsers}</div>
            </div>
            
            <div className="flex h-12 w-full rounded-2xl overflow-hidden shadow-inner border border-white/5 bg-black">
              {levels.map((l, index) => {
                const percent = totalUsers && totalUsers > 0 ? (l.userCount / totalUsers) * 100 : 0;
                if (percent === 0) return null;
                const colors = [
                  "bg-gray-500", "bg-yellow-500", "bg-pink-500", 
                  "bg-orange-500", "bg-blue-500", "bg-purple-500"
                ];
                const colorClass = colors[index % colors.length];
                return (
                  <div 
                    key={l.id} 
                    style={{ width: `${percent}%` }}
                    className={cn("h-full relative group transition-all hover:brightness-125 cursor-help", colorClass)}
                  >
                    <div className="absolute inset-0 opacity-0 group-hover:opacity-100 bg-white/20 transition-opacity" />
                  </div>
                );
              })}
            </div>
            
            <div className="mt-6 flex flex-wrap gap-4">
              {levels.map(l => (
                <div key={l.id} className="flex items-center gap-2">
                  <span className="text-lg">{getLevelIcon(l.id).emoji}</span>
                  <div className="text-sm font-bold text-gray-300">
                    {l.name} <span className="text-gray-500">({l.userCount})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
          )}

        </div>
      </div>

      {/* ── Modal: Crear Nueva Regla Dinámica ── */}
      {isCreateRuleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-md rounded-3xl border border-white/10 bg-[#0F0F16] p-6 sm:p-8 shadow-2xl text-left">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-pink-500/20 text-pink-400 flex items-center justify-center">
                  <Zap size={18} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white m-0">Nueva regla del simulador</h3>
                  <p className="text-xs text-gray-400 m-0">Solo para simular; no se guarda ni aplica a cobros</p>
                </div>
              </div>
              <button
                onClick={() => setIsCreateRuleOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateRule} className="space-y-4 mt-6">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                  Nombre de la Campaña / Regla
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Jueves 2x1 Bunz, Noche de Chicas..."
                  value={newRuleName}
                  onChange={(e) => setNewRuleName(e.target.value)}
                  className="w-full rounded-xl bg-black/60 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 transition-all placeholder:text-gray-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                  Tipo de Recompensa
                </label>
                <select
                  value={newRuleType}
                  onChange={(e) => {
                    const t = e.target.value as "MULTIPLIER" | "BONUS_FIXED" | "PERCENTAGE_BOOST";
                    setNewRuleType(t);
                    if (t === "MULTIPLIER") setNewRuleValue(2.0);
                    else if (t === "BONUS_FIXED") setNewRuleValue(300);
                    else if (t === "PERCENTAGE_BOOST") setNewRuleValue(10);
                  }}
                  className="w-full rounded-xl bg-black/60 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 transition-all"
                >
                  <option value="MULTIPLIER">Multiplicador de Bunz (Ej. 2x = Doble Bunz)</option>
                  <option value="PERCENTAGE_BOOST">Porcentaje Adicional de Cashback (+%)</option>
                  <option value="BONUS_FIXED">Bono Fijo de Bunz en cada visita (+Bunz)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-1.5">
                  {newRuleType === "MULTIPLIER" && "Factor Multiplicador (Ej. 2.0 = Doble Bunz)"}
                  {newRuleType === "PERCENTAGE_BOOST" && "Porcentaje Extra de Cashback (% adicional)"}
                  {newRuleType === "BONUS_FIXED" && "Cantidad de Bunz Extra de Regalo"}
                </label>
                <input
                  type="number"
                  step={newRuleType === "MULTIPLIER" ? "0.1" : "1"}
                  min={newRuleType === "MULTIPLIER" ? "1" : "1"}
                  required
                  value={newRuleValue}
                  onChange={(e) => setNewRuleValue(Number(e.target.value))}
                  className="w-full rounded-xl bg-black/60 border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 transition-all font-mono font-bold"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCreateRuleOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 text-xs font-bold transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-linear-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white text-xs font-black shadow-lg shadow-pink-500/25 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Plus size={14} /> Agregar al simulador
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

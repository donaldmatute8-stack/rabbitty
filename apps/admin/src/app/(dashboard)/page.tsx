"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { trpc } from "../../lib/trpc-client";
import { useBiometricLabel, useBiometricHint } from "../../lib/biometric-label";
import { Dialog, Button, Input, toast, cn } from "@rabbitty/ui";
import { TrendingUp, DollarSign, ShoppingCart, UtensilsCrossed, Activity, Building2, Lock, ArrowRight, Trash2, Fingerprint, Sparkles, Users, BookOpen } from "lucide-react";
import { useBranch } from "../../components/DashboardClientWrapper";
import { OnboardingWizard } from "../../components/OnboardingWizard";

export default function AdminPage() {
  const bioLabel = useBiometricLabel();
  const bioHint = useBiometricHint();
  const { branchId } = useBranch();
  const [currentDateStr, setCurrentDateStr] = useState<string>("");

  useEffect(() => {
    setCurrentDateStr(new Date().toLocaleDateString("es-MX", { weekday: "long", year: "numeric", month: "long", day: "numeric" }));
  }, []);
  const { data: tables } = trpc.pos.getTables.useQuery(undefined, { refetchInterval: 15000, retry: false });
  const { data: activeTabsData } = trpc.pos.getActiveTabs.useQuery(undefined, { refetchInterval: 10000, retry: false });
  const { data: crossStore } = trpc.admin.getCrossStoreKpis.useQuery(undefined, { refetchInterval: 30000, retry: false });
  const { data: pinStatus } = trpc.staff.getAdminPinStatus.useQuery(undefined, { retry: false });
  // Biometría del NEGOCIO: dueño + admins/managers de la sucursal. Una passkey
  // de Touch ID en la Mac del admin también cuenta, no solo Face ID.
  const { data: businessBio } = trpc.passkeys.businessBiometrics.useQuery(undefined, { retry: false });
  // Rabbit Chair: aviso in-app del admin cuando el negocio tiene créditos.
  const { data: chairCredits } = trpc.rabbitChair.credits.useQuery(undefined, { retry: false });
  const { data: chairStatus } = trpc.rabbitChair.status.useQuery(undefined, { retry: false });

  const utils = trpc.useUtils();
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [voidModalOrder, setVoidModalOrder] = useState<{ id: string; title: string; total: number } | null>(null);
  const [voidAdminPin, setVoidAdminPin] = useState("");
  const verifyPinMutation = trpc.staff.verifyAdminPin.useMutation();

  const voidOrderMutation = trpc.pos.voidOrder.useMutation({
    onSuccess: () => {
      utils.pos.getOrders.invalidate();
      setCancellingOrderId(null);
    },
    onError: (err) => {
      toast.error(`Error al cancelar orden: ${err.message}`);
      setCancellingOrderId(null);
    },
  });

  const handleVoidOrder = (orderId: string, orderTitle: string, total: number) => {
    setVoidAdminPin("");
    setVoidModalOrder({ id: orderId, title: orderTitle, total });
  };

  const handleConfirmVoidWithPin = async () => {
    if (!voidModalOrder) return;
    if (pinStatus?.hasAdminPin && voidAdminPin.length !== 4) {
      toast.error("Ingresa los 4 dígitos del PIN de Administrador");
      return;
    }

    try {
      if (pinStatus?.hasAdminPin) {
        await verifyPinMutation.mutateAsync({ pin: voidAdminPin });
      }
      setCancellingOrderId(voidModalOrder.id);
      await voidOrderMutation.mutateAsync({
        orderId: voidModalOrder.id,
        reason: "Anulada por administrador desde el Dashboard",
      });
      toast.success(`🐰 Orden "${voidModalOrder.title}" anulada correctamente`);
      setVoidModalOrder(null);
      setVoidAdminPin("");
    } catch (err: any) {
      toast.error(err?.message || "PIN no autorizado o error al anular comanda");
    }
  };

  // ── Feed del dashboard (server-side: 1 roundtrip, sin N+1) ──
  // Órdenes activas (máx 50 más recientes) + ventas/pagadas de HOY calculadas
  // en SQL con día America/Mexico_City. Ya no se polla getOrders completo.
  const { data: feed } = trpc.pos.getDashboardFeed.useQuery(undefined, { refetchInterval: 10000, retry: false });
  const openOrders = feed?.openOrders ?? [];
  const paidOrdersToday = feed?.paidToday.count ?? 0;
  const totalRevenue = feed?.paidToday.total ?? 0;

  // Mesas realmente ocupadas (tienen comanda activa o sesión abierta en getActiveTabs / openOrders)
  const occupiedTableIds = new Set<string>([
    ...openOrders.map((o) => o.tableId).filter((id): id is string => Boolean(id)),
    ...(activeTabsData?.activeTabs ?? []).map((t) => t.tableId).filter((id): id is string => Boolean(id)),
  ]);
  const activePhysicalTables = tables?.filter((t) => t.isActive !== false) ?? [];
  const occupiedTablesCount = activePhysicalTables.filter((t) => occupiedTableIds.has(t.id)).length;

  const { data: bunzInventory } = trpc.admin.getAffiliateBunzInventory.useQuery(undefined, { refetchInterval: 30000, retry: false });
  const { data: dwell } = trpc.dwellAnalytics.getDwellStats.useQuery(undefined, { refetchInterval: 60000, retry: false });
  const { data: readiness } = trpc.admin.getReadiness.useQuery(undefined, { refetchInterval: 30000, retry: false });
  const nowMx = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  const monthStartMx = `${nowMx.slice(0, 7)}-01`;
  const { data: todaySalesTrend } = trpc.analytics.getSalesTrends.useQuery(
    { branchId, from: nowMx, to: nowMx },
    { enabled: Boolean(branchId), retry: false },
  );
  const { data: monthSalesTrend } = trpc.analytics.getSalesTrends.useQuery(
    { branchId, from: monthStartMx, to: nowMx },
    { enabled: Boolean(branchId), retry: false },
  );
  const { data: monthExpenses } = trpc.expenses.list.useQuery(
    { startDate: monthStartMx, endDate: nowMx },
    { enabled: Boolean(branchId), retry: false },
  );
  const salesSum = (rows: Array<{ totalSales?: number | string | null }> | undefined, key: "totalSales" | "taxTotal" = "totalSales") =>
    (rows ?? []).reduce((sum, day) => sum + (Number((day as Record<string, unknown>)[key]) || 0), 0);
  const todaySalesTotal = salesSum(todaySalesTrend);
  const monthSalesTotal = salesSum(monthSalesTrend);
  const monthTaxTotal = salesSum(monthSalesTrend, "taxTotal");
  const monthExpensesTotal = (monthExpenses ?? []).reduce((sum, e: { amount?: number | string | null }) => sum + (Number(e.amount) || 0), 0);
  const features = (readiness as { features?: { nicheName?: string | null; tables?: boolean; tablesEnabled?: boolean; services?: boolean; kitchen?: boolean } } | undefined)?.features;
  const tablesEnabled = features ? features.tablesEnabled : undefined;

  const stats = [
    { label: "Ventas hoy", value: `$${totalRevenue.toFixed(2)}`, hint: `${paidOrdersToday} órdenes pagadas hoy · Ver reportes`, href: "/reports", icon: DollarSign, tone: "emerald" },
    { label: "Órdenes activas", value: openOrders.length, hint: "En curso en el POS · Abrir POS", href: "/pos", icon: ShoppingCart, tone: "amber" },
    { label: "Mesas ocupadas", value: `${occupiedTablesCount}/${activePhysicalTables.length}`, hint: "Mesas activas · Ajustar plano", href: "/table-layout", icon: UtensilsCrossed, tone: "blue" },
    { label: "Órdenes pagadas", value: paidOrdersToday, hint: "Cerradas hoy · Ver cuadre", href: "/reports/audit", icon: TrendingUp, tone: "pink" },
  ];

  return (
    <div className="adm-page pb-10">
      {/* Avisos operativos (se conservan tal cual; solo cambia el estilo) */}
      {pinStatus?.hasAdminPin && businessBio && !businessBio.available && (
        <div className="adm-banner" data-tone="emerald">
          <div className="flex items-start gap-3">
            <div className="adm-banner-icon">
              <Fingerprint className="h-4 w-4" />
            </div>
            <div>
              <h3>Activa biometría para entrar al panel sin PIN</h3>
              <p>
                El POS pedirá {bioHint} o el PIN cada vez que alguien quiera salir al panel. Con
                biometría no tienes que teclear el PIN frente al personal.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/settings?tab=security" className="adm-btn">
              Activar {bioLabel} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/biometric-check" className="text-[11px] font-bold text-cyan-300 underline">
              Diagnóstico
            </Link>
          </div>
        </div>
      )}

      {chairStatus?.enabled && (chairCredits?.creditsRemaining ?? 0) > 0 && (
        <div className="adm-banner" data-tone="red">
          <div className="flex items-start gap-3">
            <div className="adm-banner-icon">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3>Rabbit Chair · tienes {chairCredits?.creditsRemaining} activaciones de La Silla</h3>
              <p>
                Una silla, una luz y diez minutos. Configura el formato, el cupo y la carta; el POS
                te deja apartar lugar, sentar y marcar servido.
              </p>
            </div>
          </div>
          <Link href="/marketing/rabbit-chair" className="adm-btn">
            Configurar La Silla <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {pinStatus && !pinStatus.hasAdminPin && (
        <div className="adm-banner" data-tone="amber">
          <div className="flex items-start gap-3">
            <div className="adm-banner-icon">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h3>
                Aún no se ha generado un PIN de Administrador{" "}
                <span className="adm-chip" data-tone="amber">Seguridad requerida</span>
              </h3>
              <p>
                Para proteger la operación de tu negocio, autorizar cancelaciones (Voids) en el POS y
                la salida al panel, configura un PIN de 4 dígitos o biometría antes de operar.
              </p>
            </div>
          </div>
          <Link href="/settings?tab=security" className="adm-btn is-primary">
            Configurar PIN ahora <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Hero: título + bóveda Bunz + estado */}
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <Activity className="h-3.5 w-3.5" /> En vivo
          </span>
          <h1>Resumen operativo</h1>
          <p>
            {currentDateStr ? `Operación de la sucursal · ${currentDateStr}` : "Operación de la sucursal"}
            {features?.nicheName ? ` · Nicho: ${features.nicheName}` : ""}
          </p>
        </div>
        <div className="adm-hero-side">
          <div className="adm-card" style={{ padding: "12px 14px" }}>
            <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
              <span className="adm-chip" data-tone="pink">🐰 Bunz</span>
              <span className="adm-chip">{bunzInventory?.package || "Capacidad"}</span>
            </div>
            <div className="flex items-center gap-6">
              <div>
                <span className="text-[10px] uppercase tracking-wider font-bold" style={{ color: "var(--adm-text-3)" }}>
                  Para recibir
                </span>
                <p className="m-0 text-lg font-black" style={{ color: "var(--adm-text)" }}>
                  {(bunzInventory?.bunzBalance ?? 0).toLocaleString()} <span className="text-[11px] text-pink-400">BZ</span>
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider font-bold" style={{ color: "var(--adm-text-3)" }}>
                  Entregados
                </span>
                <p
                  className="m-0 text-lg font-black"
                  style={{ color: "var(--adm-text)" }}
                  title={
                    (bunzInventory as any)?.resetAt
                      ? `Histórico total: ${((bunzInventory as any)?.totalBunzMintedAllTime ?? 0).toLocaleString()} BZ`
                      : undefined
                  }
                >
                  {((bunzInventory as any)?.totalBunzMinted ?? 0).toLocaleString()} <span className="text-[11px] text-amber-400">BZ</span>
                </p>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider font-bold" style={{ color: "var(--adm-text-3)" }}>
                  Redimidos
                </span>
                <p
                  className="m-0 text-lg font-black"
                  style={{ color: "var(--adm-text)" }}
                  title={
                    (bunzInventory as any)?.resetAt
                      ? `Histórico total: ${((bunzInventory as any)?.totalBunzRedimidoAllTime ?? 0).toLocaleString()} BZ`
                      : undefined
                  }
                >
                  {((bunzInventory as any)?.totalBunzRedimido ?? 0).toLocaleString()} <span className="text-[11px] text-emerald-400">BZ</span>
                </p>
              </div>
            </div>
            <Link href="/perfil-negocio?tab=bunz" className="adm-btn is-ghost mt-1" style={{ height: 28, padding: "0 4px", fontSize: 11 }}>
              Configurar Bunz <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <span className="adm-meta-pill">
            <span className="h-2 w-2 rounded-full bg-green-500" /> Sincronizado
          </span>
        </div>
      </section>

      {/* KPIs */}
      <section className="adm-kpi-grid" aria-label="Métricas de hoy">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link key={stat.label} href={stat.href} className="adm-kpi no-underline" data-tone={stat.tone}>
              <div className="adm-kpi-top">
                <span className="adm-kpi-label">{stat.label}</span>
                <span className="adm-kpi-icon"><Icon className="h-4 w-4" /></span>
              </div>
              <p className="adm-kpi-value">{stat.value}</p>
              <p className="adm-kpi-hint">{stat.hint}</p>
            </Link>
          );
        })}
      </section>

      {/* Dinero & Contabilidad — preview + accesos directos */}
      <section className="adm-card adm-card-pad">
        <div className="adm-card-header">
          <div>
            <h2 className="adm-card-title">Dinero & Contabilidad</h2>
            <p className="adm-card-sub">Vista rápida de Inteligencia Financiera, gastos y cobros del mes.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/reports" className="adm-btn is-primary">Inteligencia Financiera</Link>
            <Link href="/reports/audit" className="adm-btn">Cuadre & Auditoría</Link>
            <Link href="/money" className="adm-btn">Resumen de dinero</Link>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link href="/reports" className="adm-mini-stat no-underline block">
            <span>Ventas hoy</span>
            <strong>${todaySalesTotal.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            <small style={{ color: "var(--adm-text-3)" }}>Hoy · ver reportes</small>
          </Link>
          <Link href="/reports" className="adm-mini-stat no-underline block">
            <span>Ventas del mes</span>
            <strong>${monthSalesTotal.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            <small style={{ color: "var(--adm-text-3)" }}>IVA del mes: ${monthTaxTotal.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</small>
          </Link>
          <Link href="/expenses" className="adm-mini-stat no-underline block">
            <span>Gastos operativos del mes</span>
            <strong className="text-amber-400">${monthExpensesTotal.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            <small style={{ color: "var(--adm-text-3)" }}>Registrar o revisar gastos</small>
          </Link>
          <div className="adm-mini-stat">
            <span>Balance del mes</span>
            <strong className={monthSalesTotal - monthExpensesTotal >= 0 ? "text-emerald-400" : "text-red-400"}>
              ${(monthSalesTotal - monthExpensesTotal).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
            <small style={{ color: "var(--adm-text-3)" }}>Ventas − gastos operativos</small>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {[
            { href: "/expenses", label: "Gastos operativos", desc: "Compras, servicios y P&L" },
            { href: "/cash-shifts", label: "Turnos de caja", desc: "Cortes X / Z y arqueos" },
            { href: "/payments", label: "Rieles de cobro", desc: "Comisiones Rabbitty y Stripe" },
            { href: "/settings/billing", label: "Facturación CFDI", desc: "PAC, timbrado y facturas" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="adm-list-row no-underline"
              style={{ padding: "11px 12px" }}
            >
              <span className="min-w-0">
                <span className="block text-[12px] font-bold" style={{ color: "var(--adm-text)" }}>{item.label}</span>
                <span className="block text-[10.5px]" style={{ color: "var(--adm-text-3)" }}>{item.desc}</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--adm-text-3)" }} />
            </Link>
          ))}
        </div>
      </section>

      {/* Órdenes activas + Mesas */}
      <section className="adm-grid-2">
        <div className="adm-card adm-card-pad flex flex-col">
          <div className="adm-card-header">
            <div>
              <h2 className="adm-card-title">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Órdenes activas
              </h2>
              <p className="adm-card-sub">Pedidos en curso en el POS; puedes anular con PIN de admin.</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="adm-chip" data-tone="amber">{openOrders.length} activas</span>
              <Link href="/pos" className="adm-btn" style={{ height: 30, padding: "0 10px", fontSize: 11 }}>Abrir POS</Link>
            </div>
          </div>

          {openOrders.length === 0 ? (
            <div className="adm-empty flex-1">
              <ShoppingCart />
              <p className="m-0 font-semibold" style={{ color: "var(--adm-text-2)" }}>Sin órdenes en curso</p>
              <p className="m-0">Los pedidos aparecerán aquí cuando se generen en el POS.</p>
            </div>
          ) : (
            <div className="adm-list flex-1 overflow-y-auto pr-1" style={{ maxHeight: 360 }}>
              {openOrders.map((order) => {
                const title = order.tableNumber != null
                  ? `Mesa ${order.tableNumber}${order.tableLocation ? ` (${order.tableLocation})` : ""}`
                  : order.orderType === "DELIVERY"
                  ? "A domicilio"
                  : order.orderType === "TO_GO"
                  ? "Para llevar"
                  : "Mostrador";
                const isPending = ["PENDING", "OPEN", "IN_PROGRESS", "READY", "CASH_PAYMENT_REQUESTED"].includes(order.status);
                return (
                  <div key={order.id} className="adm-list-row">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={cn(
                        "h-2 w-2 rounded-full shrink-0",
                        order.status === "CASH_PAYMENT_REQUESTED" ? "bg-emerald-400" : "bg-amber-400"
                      )} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[13px]" style={{ color: "var(--adm-text)" }}>{title}</span>
                          {order.customerName && (
                            <span className="adm-chip" data-tone="pink">🐰 {order.customerName}</span>
                          )}
                        </div>
                        <p className="m-0 text-[11px] mt-0.5" style={{ color: "var(--adm-text-3)" }}>
                          {new Date(order.createdAt ?? new Date()).toLocaleTimeString("es-MX", {
                            timeZone: "America/Mexico_City",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                          {order.itemsCount > 0 ? ` · ${order.itemsCount} art.` : ""}
                          {" · "}
                          {order.status === "CASH_PAYMENT_REQUESTED" ? "Pide cuenta" : order.status}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-extrabold text-[13px] text-amber-400">${order.total.toFixed(2)}</span>
                      {isPending && (
                        <button
                          type="button"
                          onClick={() => handleVoidOrder(order.id, title, order.total)}
                          disabled={cancellingOrderId === order.id}
                          title="Anular y quitar orden"
                          className="adm-icon-action is-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {tablesEnabled === false ? (
          <div className="adm-card adm-card-pad flex flex-col">
            <div className="adm-card-header">
              <div>
                <h2 className="adm-card-title">
                  <span className="h-2 w-2 rounded-full bg-amber-400" /> Estado de mesas
                </h2>
                <p className="adm-card-sub">No habilitado para tu negocio</p>
              </div>
              <span className="adm-chip" data-tone="amber">No habilitado</span>
            </div>
            <div className="adm-empty flex-1">
              <UtensilsCrossed />
              <p className="m-0 font-semibold" style={{ color: "var(--adm-text)" }}>El mapa de mesas no está habilitado</p>
              <p className="m-0 max-w-sm">
                {features?.tables === false
                  ? `Tu nicho${features?.nicheName ? ` (${features.nicheName})` : ""} no usa mapa de mesas.`
                  : "El módulo Mapa de Mesas está desactivado en la configuración de tu negocio."}
                {" "}Puedes habilitarlo o ajustar el plano cuando lo necesites.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                <Link href="/settings?tab=business" className="adm-btn is-primary">Habilitar módulo</Link>
                <Link href="/table-layout" className="adm-btn">Abrir plano</Link>
              </div>
            </div>
          </div>
        ) : (
        <div className="adm-card adm-card-pad flex flex-col">
          <div className="adm-card-header">
            <div>
              <h2 className="adm-card-title">
                <span className="h-2 w-2 rounded-full bg-blue-400" /> Estado de mesas
              </h2>
              <p className="adm-card-sub">{" "}Toca una mesa para abrir el POS.</p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="adm-chip" data-tone="emerald">Libre {activePhysicalTables.length - occupiedTablesCount}</span>
              <span className="adm-chip" data-tone="amber">Ocupada {occupiedTablesCount}</span>
              <Link href="/table-layout" className="adm-btn" style={{ height: 30, padding: "0 10px", fontSize: 11 }}>Configurar plano</Link>
            </div>
          </div>
          {!tables ? (
            <div className="adm-table-grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-[78px] animate-pulse rounded-xl" style={{ background: "var(--adm-surface-2)" }} />
              ))}
            </div>
          ) : tables.length === 0 ? (
            <div className="adm-empty flex-1">
              <UtensilsCrossed />
              <p className="m-0 font-semibold" style={{ color: "var(--adm-text-2)" }}>Sin mesas configuradas</p>
              <p className="m-0">Configura el diseño de tu salón en el plano del local.</p>
              <Link href="/table-layout" className="adm-btn is-primary mt-2">Configurar plano</Link>
            </div>
          ) : (
            <div className="adm-table-grid">
              {tables.map((table) => {
                const activeTab = activeTabsData?.activeTabs.find((t) => t.tableId === table.id);
                const activeOrder = openOrders.find((o) => o.tableId === table.id);
                const isOccupied = Boolean(activeTab || activeOrder);
                const isCashRequested = activeTab?.cashRequested || activeOrder?.status === "CASH_PAYMENT_REQUESTED";
                const tabTotal = activeTab?.total ?? activeOrder?.total ?? 0;
                const customerName = activeTab?.customer?.name || activeOrder?.customerName;
                return (
                  <Link
                    href="/pos"
                    key={table.id}
                    className={cn(
                      "adm-table-tile",
                      isCashRequested ? "is-cash" : isOccupied ? "is-occupied" : ""
                    )}
                  >
                    <span className="adm-table-dot" />
                    <strong>{table.number}</strong>
                    <small>{(table as any).location || "Mesa"}</small>
                    {isOccupied ? (
                      <span className="adm-table-tile-tag">
                        ${tabTotal.toFixed(0)}{customerName ? ` · ${customerName.split(" ")[0]}` : ""}
                      </span>
                    ) : (
                      <span className="adm-table-tile-tag">👤 {table.capacity}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
        )}
      </section>

      {/* Multi-sucursal (si aplica) */}
      {crossStore && crossStore.branchCount > 1 && (
        <section className="adm-card adm-card-pad">
          <div className="adm-card-header">
            <div className="flex items-center gap-3">
              <div className="adm-banner-icon"><Building2 className="h-4 w-4" /></div>
              <div>
                <h2 className="adm-card-title">Multi-sucursal</h2>
                <p className="adm-card-sub">{crossStore.branchCount} sucursales activas</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="adm-chip">{crossStore.totals.totalOrders} órdenes</span>
              <span className="adm-chip" data-tone="emerald">${crossStore.totals.totalRevenue.toFixed(2)}</span>
              <span className="adm-chip" data-tone="blue">{crossStore.totals.totalCustomers} clientes</span>
              <Link href="/restaurants" className="adm-btn" style={{ height: 30, padding: "0 10px", fontSize: 11 }}>Administrar sucursales</Link>
            </div>
          </div>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Sucursal</th>
                  <th>Órdenes</th>
                  <th>Ingresos</th>
                  <th>Clientes</th>
                </tr>
              </thead>
              <tbody>
                {crossStore.branches.map((b) => (
                  <tr key={b.branchId}>
                    <td style={{ color: "var(--adm-text)", fontWeight: 700 }}>{b.branchName}</td>
                    <td>{b.totalOrders}</td>
                    <td className="text-emerald-400 font-bold">${b.totalRevenue.toFixed(2)}</td>
                    <td>{b.totalCustomers}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Permanencia de Rabbitters */}
      <section className="adm-card adm-card-pad">
        <div className="adm-card-header">
          <div>
            <h2 className="adm-card-title">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Permanencia de Rabbitters
            </h2>
            <p className="adm-card-sub">GPS + check-in · la sesión se cierra a los 90 min sin señal.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/marketing/behavior" className="adm-btn">Configurar avisos</Link>
            <Link href="/marketing/audiences" className="adm-btn">Ver audiencias</Link>
          </div>
        </div>
        <div className="adm-mini-grid">
          <div className="adm-mini-stat">
            <span>En el local ahora</span>
            <strong>{dwell?.liveNow ?? 0}</strong>
          </div>
          <div className="adm-mini-stat">
            <span>Visitas hoy</span>
            <strong>{dwell?.sessionsToday ?? 0}</strong>
          </div>
          <div className="adm-mini-stat">
            <span>Estancia promedio 7d</span>
            <strong>{dwell?.avgDwell7d ?? 0} <small>min</small></strong>
          </div>
          <div className="adm-mini-stat">
            <span>Recurrentes 7d</span>
            <strong>{dwell?.repeatUsers7d ?? 0}</strong>
          </div>
        </div>
        {(dwell?.lastSessions?.length ?? 0) > 0 && (
          <div className="adm-list mt-3">
            {dwell!.lastSessions.slice(0, 5).map((s: any) => (
              <div key={s.id} className="adm-list-row" style={{ padding: "8px 12px" }}>
                <span className="text-[12px] font-semibold" style={{ color: "var(--adm-text-2)" }}>
                  {s.businessName || "Negocio"} · @{s.username || [s.firstName, s.lastName].filter(Boolean).join(" ") || "rabbitter"}
                </span>
                <span className="text-[11px]" style={{ color: "var(--adm-text-3)" }}>
                  {s.source === "gps" ? "GPS" : "Check-in"} · {s.dwellMin} min · {new Date(s.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Accesos rápidos de operación */}
      <section className="adm-card adm-card-pad">
        <div className="adm-card-header">
          <div>
            <h2 className="adm-card-title">Accesos rápidos</h2>
            <p className="adm-card-sub">Los módulos que más se usan en el día a día.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/academy" className="adm-btn"><BookOpen className="h-3.5 w-3.5" /> Guías</Link>
            <Link href="/operations-manual" className="adm-btn">Manual</Link>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {[
            { href: "/pos", label: "Abrir POS", desc: "Cobrar y mesas" },
            { href: "/staff", label: "Personal & roles", desc: "Empleados y PIN" },
            { href: "/cash-shifts", label: "Turnos de caja", desc: "Corte X / Z" },
            { href: "/kitchen", label: "Cocina / KDS", desc: "Comandas en vivo" },
            { href: "/menu", label: "Menú & productos", desc: "Catálogo, precios y fotos" },
            { href: "/inventory", label: "Inventario", desc: "Stock e insumos" },
            { href: "/recipes", label: "Recetas & costos", desc: "Escandallos y márgenes" },
            { href: "/loyalty", label: "Cashback Bunz", desc: "Recompensa y lealtad" },
            { href: "/expenses", label: "Gastos operativos", desc: "Egresos y P&L" },
            { href: "/payments", label: "Rieles de cobro", desc: "Stripe, Rabbitty y Bunz" },
            { href: "/reports", label: "Reportes", desc: "Ventas, impuestos y CSV" },
            { href: "/settings", label: "Configuración", desc: "Módulos, negocio y seguridad" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="adm-list-row no-underline"
              style={{ padding: "12px 14px" }}
            >
              <span className="min-w-0">
                <span className="block text-[12.5px] font-bold" style={{ color: "var(--adm-text)" }}>{item.label}</span>
                <span className="block text-[11px]" style={{ color: "var(--adm-text-3)" }}>{item.desc}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" style={{ color: "var(--adm-text-3)" }} />
            </Link>
          ))}
        </div>
      </section>

      <OnboardingWizard />

      {/* Modal de Anulación de Orden con PIN de Administrador */}
      <Dialog
        open={!!voidModalOrder}
        onClose={() => {
          setVoidModalOrder(null);
          setVoidAdminPin("");
        }}
        title="Anular Comanda Activa"
        className="max-w-sm w-full"
      >
        <div className="space-y-4 p-1">
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2.5">
            <Trash2 className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <div>
              <p className="font-bold text-white mb-0.5">
                {voidModalOrder?.title} (${voidModalOrder?.total.toFixed(2)} MXN)
              </p>
              <p className="text-[11px] text-gray-400 leading-relaxed">
                Esta acción cancelará la comanda y liberará la mesa o mostrador en el POS de inmediato.
              </p>
            </div>
          </div>

          {pinStatus?.hasAdminPin ? (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-300">
                PIN de Administrador / Gerente (4 dígitos)
              </label>
              <Input
                type="password"
                maxLength={4}
                value={voidAdminPin}
                onChange={(e) => setVoidAdminPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="text-center text-lg tracking-widest font-black py-2.5"
                autoFocus
              />
            </div>
          ) : (
            <p className="text-xs text-gray-400">
              ¿Confirmas la anulación de esta orden activa?
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setVoidModalOrder(null);
                setVoidAdminPin("");
              }}
              className="flex-1 py-2 font-bold text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleConfirmVoidWithPin}
              disabled={
                (pinStatus?.hasAdminPin && voidAdminPin.length !== 4) ||
                verifyPinMutation.isPending ||
                voidOrderMutation.isPending
              }
              className="flex-1 py-2 font-black text-xs bg-red-600 hover:bg-red-500 text-white disabled:opacity-40"
            >
              {verifyPinMutation.isPending || voidOrderMutation.isPending
                ? "Anulando..."
                : "Autorizar Anulación"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

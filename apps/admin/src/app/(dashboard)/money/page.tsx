"use client";

import Link from "next/link";
import { trpc } from "../../../lib/trpc-client";
import { Card, Badge } from "@rabbitty/ui";
import {
  Percent,
  TrendingUp,
  ReceiptText,
  Banknote,
  Scale,
  Repeat,
  Receipt,
  CreditCard,
  FileText,
  ArrowUpRight,
  ShoppingBag,
  CircleDollarSign,
} from "lucide-react";
import { useBranch } from "../../../components/DashboardClientWrapper";
import { BalanceAdjustmentRequest } from "./BalanceAdjustmentRequest";

/**
 * ── Dinero (hub) ────────────────────────────────────────────────────────────
 *
 * El admin tenía siete entradas sueltas de dinero (reportes, cuadre, turnos,
 * conciliaciones, reembolsos, gastos, CFDI) repartidas entre "Operación" y
 * "Configuración". Cada una hace una cosa distinta —no se fusionan— pero se
 * entiende mejor con una puerta única que explique **qué es cada una y cuándo
 * usarla**, y con el estado del día arriba.
 *
 * Nada de esto reemplaza a las herramientas: es navegación + contexto.
 */

type MoneyTool = {
  href: string;
  label: string;
  desc: string;
  when: string;
  icon: React.ComponentType<{ className?: string; size?: number }>;
  group: "diario" | "mensual" | "fiscal";
};

const TOOLS: MoneyTool[] = [
  {
    href: "/cash-shifts",
    label: "Turnos de caja",
    desc: "Apertura, cortes X/Y, arqueo y diferencia por cajero.",
    when: "Cada turno, todos los días",
    icon: Banknote,
    group: "diario",
  },
  {
    href: "/reports",
    label: "Reportes & ingresos",
    desc: "Ventas, ticket promedio, medios de pago y horas pico.",
    when: "Al cerrar el día y al revisar la semana",
    icon: TrendingUp,
    group: "diario",
  },
  {
    href: "/reports/audit",
    label: "Cuadre & auditoría",
    desc: "Cruza cobros, propinas y propinas de tarjeta contra los tickets.",
    when: "Cuando algo no cuadra",
    icon: ReceiptText,
    group: "mensual",
  },
  {
    href: "/refunds",
    label: "Reembolsos & ajustes",
    desc: "Devoluciones y correcciones con su rastro en el ledger.",
    when: "Sólo cuando hay una devolución",
    icon: Repeat,
    group: "diario",
  },
  {
    href: "/expenses",
    label: "Gastos operativos",
    desc: "Compras, servicios y nómina; alimenta el P&L.",
    when: "Al recibir un gasto",
    icon: Receipt,
    group: "mensual",
  },
  {
    href: "/conciliaciones",
    label: "Conciliaciones Bunz",
    desc: "Cuadre de Bunz emitidos, canjeados y respaldo del negocio.",
    when: "Al cerrar el mes o si cambia el pozo",
    icon: Scale,
    group: "mensual",
  },
  {
    href: "/payments",
    label: "Rieles de cobro",
    desc: "Qué métodos acepta el local y con qué capacidades.",
    when: "Al configurar o cambiar de terminal",
    icon: CreditCard,
    group: "fiscal",
  },
  {
    href: "/settings/billing",
    label: "Facturación CFDI",
    desc: "Datos fiscales y timbrado del negocio.",
    when: "Al darte de alta y cuando cambie tu RFC",
    icon: FileText,
    group: "fiscal",
  },
];

const GROUP_TITLES: Record<MoneyTool["group"], { title: string; hint: string }> = {
  diario: { title: "Todos los días", hint: "Lo que se toca al abrir y cerrar" },
  mensual: { title: "Revisión periódica", hint: "Cierre de mes, cuadre y respaldo" },
  fiscal: { title: "Configuración", hint: "Se ajusta pocas veces" },
};

function money(value: number): string {
  return value.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
}

export default function MoneyPage() {
  const { branchId: activeBranchId } = useBranch();
  const { data: branchOptions } = trpc.admin.getBranches.useQuery(undefined, { retry: false });
  const branchId = activeBranchId || branchOptions?.[0]?.id || "";

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;

  const { data: todaySales } = trpc.analytics.getSalesTrends.useQuery(
    { branchId, from: today, to: today },
    { enabled: Boolean(branchId), retry: false },
  );
  const { data: monthSales } = trpc.analytics.getSalesTrends.useQuery(
    { branchId, from: monthStart, to: today },
    { enabled: Boolean(branchId), retry: false },
  );
  const { data: storeTotals } = trpc.admin.getStoreProducts.useQuery(undefined, { retry: false });
  const { data: commission } = trpc.admin.getCommissionSummary.useQuery(undefined, { retry: false });

  // `getSalesTrends` devuelve una fila por día con `totalSales`.
  const sumDays = (rows: Array<{ totalSales?: number | string | null }> | undefined): number =>
    (rows ?? []).reduce((sum, day) => sum + (Number(day.totalSales) || 0), 0);
  const todayTotal = sumDays(todaySales);
  const monthTotal = sumDays(monthSales);

  return (
    <div className="adm-page pb-10">
      <section className="adm-hero">
        <div>
          <span className="adm-eyebrow">
            <CircleDollarSign className="h-3.5 w-3.5" /> Contabilidad
          </span>
          <h1>Dinero</h1>
          <p>
            El estado de hoy y la puerta a cada herramienta. Cada una responde una pregunta
            distinta y aquí se ve cuál toca.
          </p>
        </div>
      </section>

      {/* Estado del día */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Resumen de dinero">
        <div className="adm-kpi" data-tone="emerald">
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">Ventas de hoy</span>
            <span className="adm-kpi-icon"><TrendingUp className="h-4 w-4" /></span>
          </div>
          <p className="adm-kpi-value">{money(todayTotal)}</p>
          <p className="adm-kpi-hint">Corte del día</p>
        </div>
        <div className="adm-kpi" data-tone="blue">
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">Ventas del mes</span>
            <span className="adm-kpi-icon"><BarChart3Icon /></span>
          </div>
          <p className="adm-kpi-value">{money(monthTotal)}</p>
          <p className="adm-kpi-hint">Acumulado mensual</p>
        </div>
        <div className="adm-kpi">
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">Tienda (30 d)</span>
            <span className="adm-kpi-icon"><ShoppingBag className="h-4 w-4" /></span>
          </div>
          <p className="adm-kpi-value">{money(storeTotals?.totals.revenue30d ?? 0)}</p>
          <p className="adm-kpi-hint">Ingresos de tienda</p>
        </div>
        <div className="adm-kpi" data-tone="pink">
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">Comisión plataforma (30 d)</span>
            <span className="adm-kpi-icon"><Percent className="h-4 w-4" /></span>
          </div>
          <p className="adm-kpi-value">{money((commission?.last30d ?? 0) / 100)}</p>
          <p className="adm-kpi-hint">
            {commission?.enabled
              ? `${((commission.pct ?? 0) * 100).toFixed(2)} % · ${commission.last30dOrders} ventas`
              : "Apagada"}
          </p>
        </div>
        <div className="adm-kpi">
          <div className="adm-kpi-top">
            <span className="adm-kpi-label">Margen tienda</span>
            <span className="adm-kpi-icon"><CircleDollarSign className="h-4 w-4" /></span>
          </div>
          <p className={`adm-kpi-value ${(storeTotals?.totals.margin30d ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {money(storeTotals?.totals.margin30d ?? 0)}
          </p>
          <p className="adm-kpi-hint">Últimos 30 días</p>
        </div>
      </section>

      <BalanceAdjustmentRequest />

      {/* Herramientas por cadencia */}
      {(["diario", "mensual", "fiscal"] as const).map((group) => (
        <section key={group} className="adm-card adm-card-pad">
          <div className="adm-card-header">
            <div>
              <h2 className="adm-card-title">{GROUP_TITLES[group].title}</h2>
              <p className="adm-card-sub">{GROUP_TITLES[group].hint}</p>
            </div>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {TOOLS.filter((tool) => tool.group === group).map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className="adm-list-row no-underline"
                  style={{ alignItems: "flex-start", padding: "13px 14px" }}
                >
                  <span className="flex items-start gap-3 min-w-0">
                    <span className="adm-kpi-icon shrink-0" style={{ width: 36, height: 36 }}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-[13px] font-bold" style={{ color: "var(--adm-text)" }}>
                        {tool.label}
                        <ArrowUpRight className="h-3.5 w-3.5" style={{ color: "var(--adm-text-3)" }} />
                      </span>
                      <span className="block mt-0.5 text-[11.5px] leading-relaxed" style={{ color: "var(--adm-text-2)" }}>
                        {tool.desc}
                      </span>
                      <span className="adm-chip mt-2 inline-flex">{tool.when}</span>
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      <ChatNote />
    </div>
  );
}

function BarChart3Icon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v18h18M8 17V9m4 8V5m4 12v-6" />
    </svg>
  );
}

/** Nota fija: qué NO hace este hub, para que no se espere magia. */
function ChatNote() {
  return (
    <div className="adm-card adm-card-pad">
      <p className="m-0 text-[11.5px] leading-relaxed" style={{ color: "var(--adm-text-3)" }}>
        Este hub no recalcula nada: muestra el resumen y te lleva a la herramienta. Los números
        vienen de reportes, gastos y del catálogo de la tienda, que siguen siendo la única fuente
        de verdad. Si un dato no cuadra, el lugar para investigarlo es{" "}
        <Link href="/reports/audit" className="font-bold text-pink-400 underline underline-offset-2">
          Cuadre & auditoría
        </Link>
        .
      </p>
    </div>
  );
}

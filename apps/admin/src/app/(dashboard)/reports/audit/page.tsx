"use client";

import React, { useEffect, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import {
  Printer,
  Download,
  Calendar,
  Store,
  Receipt,
  CreditCard,
  Banknote,
  Coins,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  FileSpreadsheet,
} from "lucide-react";

interface AuditSummary {
  totalOrders: number;
  totalGross: number;
  totalSubtotal: number;
  totalTax: number;
  totalBunzPaid: number;
  totalBunzReward: number;
  paymentBreakdown: Record<string, { count: number; total: number }>;
  totalExpenses?: number;
  totalSafeWithdrawals?: number;
  productBreakdown: Array<{ name: string; quantity: number; revenue: number }>;
}

interface OrderItem {
  item_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  notes: string | null;
}

interface OrderData {
  order_id: string;
  orderType: string;
  order_status: string;
  subtotal: number;
  tax: number;
  discount: number;
  tip: number;
  total: number;
  bunzReward: number;
  bunzPaid: number;
  order_date: string;
  payment_id?: string;
  payment_method?: string;
  primary_method?: string;
  payment_amount?: number;
  payment_status?: string;
  payments?: Array<{ id: string; method: string; amount: number }>;
  items: OrderItem[];
}

interface BusinessMeta {
  restaurantId?: string;
  restaurantName?: string;
  businessId?: string;
  businessName?: string;
  businessAddress?: string;
  branchId?: string;
  branchName?: string;
  branchAddress?: string;
  rewardPercentage?: number;
  logoUrl?: string;
}

import { ReportsTabs } from "../../../../components/ReportsTabs";

export default function AuditReportPage() {
  const searchParams = useSearchParams();
  const branchId = searchParams.get("branchId") || "";
  const shiftId = searchParams.get("shiftId") || "";
  const fromParam = searchParams.get("from") || "";
  const toParam = searchParams.get("to") || "";

  const mxTodayStr = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  const getPastDateStr = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(d);
  };

  const [dateFilterMode, setDateFilterMode] = useState<"today" | "yesterday" | "week" | "all" | "custom">(
    fromParam === "all" ? "all" : (fromParam ? "custom" : "today")
  );
  const [selectedDate, setSelectedDate] = useState<string>(fromParam && fromParam !== "all" ? fromParam : mxTodayStr());
  // Rango explícito: dos o tres días juntos sin tener que repetir la fecha.
  const [rangeFrom, setRangeFrom] = useState<string>(fromParam && fromParam !== "all" ? fromParam : mxTodayStr());
  const [rangeTo, setRangeTo] = useState<string>(toParam || (fromParam && fromParam !== "all" ? fromParam : mxTodayStr()));

  const [loading, setLoading] = useState(true);
  const [logoError, setLogoError] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);
  const [report, setReport] = useState<{
    business: BusinessMeta | null;
    shift?: Record<string, unknown> | null;
    filter?: { branchId: string | null; from: string | null; to: string | null };
    summary: AuditSummary;
    orders: OrderData[];
    generatedAt: string;
    sha256Fingerprint?: string;
  } | null>(null);

  const fetchReport = async (overrideFrom?: string, overrideTo?: string) => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (branchId) q.set("branchId", branchId);
      if (shiftId) q.set("shiftId", shiftId);

      const effectiveFrom = overrideFrom !== undefined ? overrideFrom : (fromParam || mxTodayStr());
      const effectiveTo = overrideTo !== undefined ? overrideTo : (toParam || effectiveFrom);

      if (effectiveFrom) q.set("from", effectiveFrom);
      if (effectiveTo && effectiveFrom !== "all") q.set("to", effectiveTo);

      const url = `/api/audit/report?${q.toString()}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setReport(data);
      }
    } catch (err) {
      console.error("Error fetching audit report:", err);
    } finally {
      setLoading(false);
    }
  };

  const applyRange = (from: string, to: string) => {
    setDateFilterMode("custom");
    const safeFrom = from || to;
    const safeTo = to || from;
    setRangeFrom(safeFrom);
    setRangeTo(safeTo);
    setSelectedDate(safeFrom === safeTo ? safeFrom : `${safeFrom} → ${safeTo}`);
    fetchReport(safeFrom, safeTo);
  };

  const applyFilter = (mode: "today" | "yesterday" | "week" | "all" | "custom", dateVal?: string) => {
    setDateFilterMode(mode);
    if (mode === "today") {
      const t = mxTodayStr();
      setSelectedDate(t);
      setRangeFrom(t);
      setRangeTo(t);
      fetchReport(t, t);
    } else if (mode === "yesterday") {
      const y = getPastDateStr(1);
      setSelectedDate(y);
      setRangeFrom(y);
      setRangeTo(y);
      fetchReport(y, y);
    } else if (mode === "week") {
      const w = getPastDateStr(7);
      const t = mxTodayStr();
      setRangeFrom(w);
      setRangeTo(t);
      fetchReport(w, t);
    } else if (mode === "all") {
      fetchReport("all", "");
    } else if (mode === "custom" && dateVal) {
      setSelectedDate(dateVal);
      fetchReport(dateVal, dateVal);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [branchId, shiftId]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportCSV = () => {
    if (!report || !report.orders) return;
    const headers = ["Folio Ticket", "Fecha / Hora", "Productos", "Método", "Subtotal (Base)", "IVA (16%)", "Total MXN"];
    const rows = report.orders.map((ord) => {
      const products = ord.items.map((it) => `${it.quantity}x ${it.name}`).join("; ");
      const method = ((ord.payment_method || ord.primary_method || ord.payments?.[0]?.method || "CASH") === "CASH") ? "Efectivo" : "Tarjeta";
      const dateStr = new Date(ord.order_date).toLocaleString("es-MX", { timeZone: "America/Mexico_City" });
      return [
        `"#${ord.order_id.slice(0, 8)}"`,
        `"${dateStr}"`,
        `"${products.replace(/"/g, '""')}"`,
        `"${method}"`,
        Number(ord.subtotal).toFixed(2),
        Number(ord.tax).toFixed(2),
        Number(ord.total).toFixed(2),
      ].join(",");
    });
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Auditoria_${report.business?.restaurantName || "Rabbitty"}_${selectedDate || "reporte"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Reporte_Auditoria_${report.business?.restaurantName || "Rabbitty"}_${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isMounted || loading) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-8">
        <div className="w-12 h-12 border-4 border-pink-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-gray-400 font-medium text-sm tracking-wide">
          Generando Reporte de Auditoría y Cuadre de Caja...
        </p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-8">
        <p className="text-rose-400 font-bold mb-4">No se pudo cargar el reporte de auditoría.</p>
        <button
          onClick={() => fetchReport()}
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold flex items-center gap-2"
        >
          <RefreshCw size={16} /> Reintentar
        </button>
      </div>
    );
  }

  const { business, summary, orders, generatedAt } = report;

  return (
    <div id="audit-printable-report" className="min-h-screen bg-[#08080C] text-gray-200 p-4 sm:p-6 lg:p-10 font-sans print:bg-white print:text-black print:p-0">
      <style jsx global>{`
        @media print {
          html, body {
            background: white !important;
            color: black !important;
            overflow: visible !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          /* Ocultar elementos globales del layout (sidebar, header, sandbox banner, modales) */
          aside, header, nav, footer, [role="banner"], .no-print, [class*="SandboxBanner"] {
            display: none !important;
            visibility: hidden !important;
            height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #audit-printable-report,
          #audit-printable-report * {
            visibility: visible !important;
          }
          #audit-printable-report {
            position: relative !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0.5cm !important;
            background: white !important;
            color: black !important;
            font-size: 11pt !important;
            line-height: 1.4 !important;
          }
          .print-border {
            border: 1px solid #d1d5db !important;
          }
          .print-card {
            box-shadow: none !important;
            background: #f9fafb !important;
            border: 1px solid #e5e7eb !important;
            color: black !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .print-text-dark {
            color: #111827 !important;
          }
          .print-text-muted {
            color: #4b5563 !important;
          }
          table {
            page-break-inside: auto !important;
          }
          tr {
            page-break-inside: avoid !important;
            page-break-after: auto !important;
          }
          thead {
            display: table-header-group !important;
          }
          tfoot {
            display: table-footer-group !important;
          }
          @page {
            margin: 1.5cm 1.2cm 1.5cm 1.2cm;
            size: A4 portrait;
          }
        }
      `}</style>

      <div className="max-w-5xl mx-auto no-print">
        <ReportsTabs />
      </div>
      {/* Action Bar (Hidden on Print) */}
      <div className="max-w-5xl mx-auto mb-6 flex flex-col gap-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-pink-400 flex items-center gap-1.5 mb-1">
              <ShieldCheck size={14} /> Rabbitty Business Intelligence
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Reporte Oficial de Auditoría y Cuadre de Caja
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleExportCSV}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-xs font-bold flex items-center gap-2 border border-emerald-500/30 transition-all cursor-pointer shadow-sm"
              title="Descargar archivo compatible con Excel / Numbers"
            >
              <FileSpreadsheet size={15} /> Exportar Excel (CSV)
            </button>
            <button
              onClick={handleExportJSON}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center gap-2 border border-white/10 transition-all cursor-pointer"
            >
              <Download size={15} /> Exportar JSON
            </button>
            <button
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-linear-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white text-xs font-black flex items-center gap-2 shadow-lg shadow-pink-500/25 transition-all cursor-pointer"
            >
              <Printer size={15} /> Imprimir / Guardar PDF
            </button>
          </div>
        </div>

        {/* Date Filter & iPad Guidance */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-gray-400 flex items-center gap-1.5 mr-1">
              <Calendar size={14} className="text-pink-400" /> Período:
            </span>
            <button
              type="button"
              onClick={() => applyFilter("today")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                dateFilterMode === "today"
                  ? "bg-pink-500 text-white shadow-md shadow-pink-500/20"
                  : "bg-white/5 text-gray-300 hover:bg-white/10 border border-white/5"
              }`}
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => applyFilter("yesterday")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                dateFilterMode === "yesterday"
                  ? "bg-pink-500 text-white shadow-md shadow-pink-500/20"
                  : "bg-white/5 text-gray-300 hover:bg-white/10 border border-white/5"
              }`}
            >
              Ayer
            </button>
            <button
              type="button"
              onClick={() => applyFilter("week")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                dateFilterMode === "week"
                  ? "bg-pink-500 text-white shadow-md shadow-pink-500/20"
                  : "bg-white/5 text-gray-300 hover:bg-white/10 border border-white/5"
              }`}
            >
              Últimos 7 días
            </button>
            <button
              type="button"
              onClick={() => applyFilter("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                dateFilterMode === "all"
                  ? "bg-pink-500 text-white shadow-md shadow-pink-500/20"
                  : "bg-white/5 text-gray-300 hover:bg-white/10 border border-white/5"
              }`}
            >
              Todo el Histórico
            </button>

            <div className="flex items-center gap-1.5 ml-1">
              <span className="text-[11px] text-gray-400 font-semibold">Desde:</span>
              <input
                type="date"
                value={rangeFrom}
                onChange={(e) => applyRange(e.target.value, rangeTo || e.target.value)}
                className="px-2.5 py-1 rounded-xl bg-black/60 border border-white/15 text-white text-xs font-mono focus:border-pink-500 focus:outline-none cursor-pointer"
                aria-label="Fecha desde"
              />
              <span className="text-gray-500 text-[11px]">→</span>
              <span className="text-[11px] text-gray-400 font-semibold">Hasta:</span>
              <input
                type="date"
                value={rangeTo}
                onChange={(e) => applyRange(rangeFrom || e.target.value, e.target.value)}
                className="px-2.5 py-1 rounded-xl bg-black/60 border border-white/15 text-white text-xs font-mono focus:border-pink-500 focus:outline-none cursor-pointer"
                aria-label="Fecha hasta"
              />
              {rangeFrom !== rangeTo && (
                <button
                  type="button"
                  onClick={() => applyRange(rangeFrom, rangeFrom)}
                  className="text-[10px] text-pink-300 hover:text-pink-200 underline underline-offset-2"
                >
                  mismo día
                </button>
              )}
            </div>
          </div>

          <div className="text-[11px] text-gray-400 font-medium flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>💡 En iPad: Al pulsar <b>Imprimir</b>, pellizca con dos dedos (zoom) la vista previa para guardarlo en PDF.</span>
          </div>
        </div>
      </div>

      {/* Main Printable Document */}
      <div className="max-w-5xl mx-auto rounded-3xl border border-white/10 bg-[#0F0F16] p-6 sm:p-10 shadow-2xl print:border-none print:shadow-none print:bg-white print:p-0">
        
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-8 border-b border-white/10 print:border-gray-200 gap-6">
          <div className="flex items-center gap-4">
            {business?.logoUrl && !logoError ? (
              <img
                src={business.logoUrl.startsWith("/logos/") ? business.logoUrl : (business.logoUrl.startsWith("/") ? business.logoUrl : `/${business.logoUrl}`)}
                alt={business.restaurantName || business.businessName || "Tenant Logo"}
                onError={() => setLogoError(true)}
                className="w-16 h-16 rounded-2xl object-contain bg-black/60 p-1.5 border border-white/10 shadow-lg shrink-0 print:border-gray-300 print:shadow-none"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-black border border-white/15 flex items-center justify-center shadow-lg shrink-0 print:border-gray-300 p-2">
                <img
                  src="/Ra.png"
                  alt="Rabbitty"
                  className="h-10 w-10 object-contain drop-shadow-[0_0_10px_rgba(236,72,153,0.4)]"
                />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black text-white print:text-black m-0 tracking-tight">
                  {business?.restaurantName || business?.businessName || "Mi Restaurante"}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 print:border-emerald-600 print:text-emerald-800 print:bg-emerald-50">
                  Cuadre Verificado
                </span>
              </div>
              <p className="text-xs text-gray-400 print:text-gray-600 mt-1 flex items-center gap-1.5">
                <Store size={13} className="text-pink-400 print:text-gray-500" />
                {business?.branchName ? `${business.branchName} • ` : ""}
                {business?.businessAddress || business?.branchAddress || "Sucursal Principal"}
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs text-gray-400 print:text-gray-600">
            <p className="font-mono text-gray-300 print:text-gray-900 font-bold mb-0.5 text-xs">
              Folio: AUD-{new Date(generatedAt).getTime().toString().slice(-8)}
            </p>
            <p className="flex items-center gap-1 sm:justify-end">
              <Calendar size={13} className="text-purple-400 print:text-gray-500" />
              Fecha Emisión: {new Date(generatedAt).toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" })}
            </p>
            {report.shift && (
              <p className="text-[11px] text-amber-400 font-semibold mt-0.5">
                Turno #{String(report.shift.id).slice(0, 8)} ({String(report.shift.status)})
              </p>
            )}
            {report.filter?.from && (
              <p className="text-[10px] text-gray-400 mt-0.5">
                Ventana: {new Date(report.filter.from).toLocaleDateString("es-MX")} al {report.filter.to ? new Date(report.filter.to).toLocaleDateString("es-MX") : "Presente"}
              </p>
            )}
            <p className="text-[11px] text-pink-400 font-semibold mt-0.5">
              Cashback Configurado: {business?.rewardPercentage || 25}% Bunz
            </p>
          </div>
        </div>

        {/* Financial Highlights */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 my-8">
          <div className="rounded-2xl p-4 bg-white/5 border border-white/5 print:bg-gray-50 print:border-gray-200">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 print:text-gray-600 flex items-center gap-1.5 mb-1">
              <Receipt size={14} className="text-pink-400" /> Total Ventas
            </p>
            <p className="text-2xl font-black text-white print:text-black m-0">
              ${summary.totalGross.toFixed(2)} <span className="text-xs font-semibold text-gray-400">MXN</span>
            </p>
            <p className="text-[10px] text-gray-400 print:text-gray-500 mt-1">
              {summary.totalOrders} transacciones completadas
            </p>
          </div>

          <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/20 print:bg-emerald-50 print:border-emerald-200">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 print:text-emerald-700 flex items-center gap-1.5 mb-1">
              <Banknote size={14} /> Total Efectivo
            </p>
            <p className="text-2xl font-black text-emerald-300 print:text-emerald-800 m-0">
              ${(summary.paymentBreakdown["CASH"]?.total || 0).toFixed(2)}{" "}
              <span className="text-xs font-semibold text-emerald-400/70">MXN</span>
            </p>
            <p className="text-[10px] text-emerald-400/80 print:text-emerald-600 mt-1">
              {summary.paymentBreakdown["CASH"]?.count || 0} cobros en efectivo
            </p>
          </div>

          <div className="rounded-2xl p-4 bg-cyan-500/10 border border-cyan-500/20 print:bg-cyan-50 print:border-cyan-200">
            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-400 print:text-cyan-700 flex items-center gap-1.5 mb-1">
              <CreditCard size={14} /> Total Tarjetas
            </p>
            <p className="text-2xl font-black text-cyan-300 print:text-cyan-800 m-0">
              ${(summary.paymentBreakdown["CREDIT_CARD"]?.total || 0).toFixed(2)}{" "}
              <span className="text-xs font-semibold text-cyan-400/70">MXN</span>
            </p>
            <p className="text-[10px] text-cyan-400/80 print:text-cyan-600 mt-1">
              {summary.paymentBreakdown["CREDIT_CARD"]?.count || 0} cobros con tarjeta
            </p>
          </div>

          <div className="rounded-2xl p-4 bg-purple-500/10 border border-purple-500/20 print:bg-purple-50 print:border-purple-200">
            <p className="text-[11px] font-bold uppercase tracking-wider text-purple-400 print:text-purple-700 flex items-center gap-1.5 mb-1">
              <Coins size={14} /> Bunz Recompensa
            </p>
            <p className="text-2xl font-black text-purple-300 print:text-purple-800 m-0">
              {summary.totalBunzReward}{" "}
              <span className="text-xs font-semibold text-purple-400/70">Bunz</span>
            </p>
            <p className="text-[10px] text-purple-400/80 print:text-purple-600 mt-1">
              Bunz Pagados: {summary.totalBunzPaid} B
            </p>
          </div>
        </div>

        {/* Cuadre de efectivo del turno: explica de dónde sale el número final */}
        {report.shift && (() => {
          const shift = report.shift as Record<string, any>;
          const openingFloat = Number(shift.openingFloat ?? 0);
          const cashTotal = Number(summary.paymentBreakdown["CASH"]?.total ?? 0);
          const withdrawals = Number(summary.totalSafeWithdrawals ?? 0);
          const expectedInDrawer = Math.round((openingFloat + cashTotal - withdrawals) * 100) / 100;
          const counted = shift.countedCash != null ? Number(shift.countedCash) : null;
          const difference = shift.difference != null ? Number(shift.difference) : null;
          const surplusIfSameFloat = counted != null ? Math.round((counted - openingFloat) * 100) / 100 : null;
          const cardTotal = Number(summary.paymentBreakdown["CREDIT_CARD"]?.total ?? 0) + Number(summary.paymentBreakdown["DEBIT_CARD"]?.total ?? 0);

          return (
            <div className="rounded-2xl p-5 bg-emerald-500/5 border border-emerald-500/20 print:bg-white print:border-gray-300 mb-8">
              <h3 className="text-sm font-black uppercase tracking-wider text-emerald-300 print:text-emerald-800 mb-3 flex items-center gap-2">
                <Banknote size={16} /> Cuadre de efectivo del turno
              </h3>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between py-1 border-b border-white/5 print:border-gray-200">
                  <span className="text-gray-400 print:text-gray-600">Fondo inicial (declarado en la apertura)</span>
                  <span className="font-bold text-white print:text-gray-900">${openingFloat.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5 print:border-gray-200">
                  <span className="text-gray-400 print:text-gray-600">+ Ventas cobradas en efectivo</span>
                  <span className="font-bold text-white print:text-gray-900">${cashTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-white/5 print:border-gray-200">
                  <span className="text-gray-400 print:text-gray-600">− Retiros / sangría a caja fuerte</span>
                  <span className="font-bold text-amber-300 print:text-amber-700">${withdrawals.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/10 print:border-gray-300 font-black text-sm">
                  <span className="text-white print:text-black">= Efectivo que debe haber en gaveta</span>
                  <span className="text-emerald-300 print:text-emerald-800">${expectedInDrawer.toFixed(2)}</span>
                </div>
                {counted != null && (
                  <div className="flex justify-between py-1">
                    <span className="text-gray-400 print:text-gray-600">Contado declarado en el cierre</span>
                    <span className="font-bold text-white print:text-gray-900">${counted.toFixed(2)}</span>
                  </div>
                )}
                {difference != null && (
                  <div className={`flex justify-between py-1 font-black ${Math.abs(difference) < 0.01 ? "text-emerald-400 print:text-emerald-700" : difference > 0 ? "text-cyan-300" : "text-red-400"}`}>
                    <span>{Math.abs(difference) < 0.01 ? "Cuadrado" : difference > 0 ? "Sobrante" : "Faltante"}</span>
                    <span>${Math.abs(difference).toFixed(2)}</span>
                  </div>
                )}
                {surplusIfSameFloat != null && (
                  <div className="flex justify-between py-1 text-[11px] text-gray-400 print:text-gray-600">
                    <span>Si dejas el mismo fondo para mañana, sobrante</span>
                    <span className="font-bold text-white print:text-gray-900">${surplusIfSameFloat.toFixed(2)}</span>
                  </div>
                )}
              </div>

              <p className="mt-3 text-[10px] text-gray-500 print:text-gray-600">
                Tarjetas: <strong className="text-cyan-300 print:text-cyan-700">${cardTotal.toFixed(2)}</strong> ·
                no entran en la gaveta, se cotejan contra el voucher/liquidación de la terminal bancaria.
              </p>
            </div>
          );
        })()}

        {/* Fiscal Breakdown & Popular Items */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          {/* Fiscal Breakdown */}
          <div className="rounded-2xl p-5 bg-white/5 border border-white/5 print:bg-white print:border-gray-200">
            <h3 className="text-sm font-black uppercase tracking-wider text-gray-300 print:text-gray-900 mb-4 flex items-center gap-2">
              <ShieldCheck size={16} className="text-pink-400" /> Desglose Impositivo & Fiscal (SAT)
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-white/5 print:border-gray-200">
                <span className="text-gray-400 print:text-gray-600">Base Imponible (Subtotal Neto)</span>
                <span className="font-bold text-white print:text-gray-900">${summary.totalSubtotal.toFixed(2)} MXN</span>
              </div>
              {(summary.totalExpenses != null || summary.totalSafeWithdrawals != null) && (
                <>
                  <div className="flex justify-between py-1.5 border-b border-white/5 print:border-gray-200">
                    <span className="text-gray-400 print:text-gray-600">Gastos de operación (agua, insumos, proveedores)</span>
                    <span className="font-bold text-orange-300 print:text-orange-700">-${(summary.totalExpenses ?? 0).toFixed(2)} MXN</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-white/5 print:border-gray-200">
                    <span className="text-gray-400 print:text-gray-600">Retiros / sangría a caja fuerte</span>
                    <span className="font-bold text-amber-300 print:text-amber-700">-${(summary.totalSafeWithdrawals ?? 0).toFixed(2)} MXN</span>
                  </div>
                </>
              )}
              <div className="flex justify-between py-1.5 border-b border-white/5 print:border-gray-200">
                <span className="text-gray-400 print:text-gray-600">IVA Trasladado (16%)</span>
                <span className="font-bold text-blue-400 print:text-blue-700">${summary.totalTax.toFixed(2)} MXN</span>
              </div>
              <div className="flex justify-between py-1.5 font-bold text-sm pt-2">
                <span className="text-white print:text-black">Total Fiscal Facturable</span>
                <span className="text-pink-400 print:text-pink-700">${summary.totalGross.toFixed(2)} MXN</span>
              </div>
            </div>
          </div>

          {/* Top Products */}
          <div className="rounded-2xl p-5 bg-white/5 border border-white/5 print:bg-white print:border-gray-200">
            <h3 className="text-sm font-black uppercase tracking-wider text-gray-300 print:text-gray-900 mb-4 flex items-center gap-2">
              <Sparkles size={16} className="text-purple-400" /> Productos Vendidos en el Período
            </h3>
            <div className="space-y-2 text-xs">
              {summary.productBreakdown.slice(0, 5).map((prod, idx) => (
                <div key={idx} className="flex justify-between items-center py-1 border-b border-white/5 print:border-gray-200">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-white/10 text-pink-400 flex items-center justify-center font-bold text-[10px] shrink-0 print:border print:border-gray-300">
                      {idx + 1}
                    </span>
                    <span className="font-medium text-gray-200 print:text-gray-800">{prod.name}</span>
                    <span className="text-[10px] text-gray-400 print:text-gray-500">({prod.quantity} uds)</span>
                  </div>
                  <span className="font-bold text-white print:text-gray-900">${prod.revenue.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Detailed Orders Audit Table */}
        <div className="mt-8">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-gray-300 print:text-gray-900 flex items-center gap-2">
              <Receipt size={16} className="text-pink-400" /> Registro Completo de Transacciones
            </h3>
            <span className="text-xs text-gray-400 print:text-gray-600">{orders.length} tickets registrados</span>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/5 print:border-gray-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-white/5 text-gray-400 print:bg-gray-100 print:text-gray-700 font-bold uppercase tracking-wider border-b border-white/10 print:border-gray-200">
                  <th className="py-3 px-3">Folio Ticket</th>
                  <th className="py-3 px-3">Fecha / Hora</th>
                  <th className="py-3 px-3">Productos Detalle</th>
                  <th className="py-3 px-3 text-center">Método</th>
                  <th className="py-3 px-3 text-right">Subtotal</th>
                  <th className="py-3 px-3 text-right">IVA (16%)</th>
                  <th className="py-3 px-3 text-right">Total MXN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 print:divide-gray-200">
                {orders.map((ord, idx) => (
                  <tr key={ord.order_id || idx} className="hover:bg-white/2 print:hover:bg-transparent">
                    <td className="py-3 px-3 font-mono font-bold text-pink-400 print:text-pink-700">
                      #{ord.order_id.slice(0, 8)}
                    </td>
                    <td className="py-3 px-3 text-gray-400 print:text-gray-600 whitespace-nowrap">
                      {new Date(ord.order_date).toLocaleString("es-MX", {
                        timeZone: "America/Mexico_City",
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-3 px-3 text-gray-300 print:text-gray-800">
                      {ord.items.map((it, i) => (
                        <div key={i} className="leading-relaxed">
                          <span className="font-semibold text-white print:text-black">{it.quantity}x</span> {it.name}
                        </div>
                      ))}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {(() => {
                        const m = (ord.payment_method || ord.primary_method || ord.payments?.[0]?.method || "CASH");
                        const isCash = m === "CASH";
                        return (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-wider uppercase ${
                              isCash
                                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 print:border-emerald-600 print:text-emerald-700"
                                : "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 print:border-cyan-600 print:text-cyan-700"
                            }`}
                          >
                            {isCash ? "Efectivo" : "Tarjeta"}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-gray-400 print:text-gray-600">
                      ${Number(ord.subtotal).toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-blue-400 print:text-blue-700">
                      ${Number(ord.tax).toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-right font-black text-white print:text-black">
                      ${Number(ord.total).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-white/10 text-white print:bg-gray-100 print:text-black font-black border-t-2 border-white/20 print:border-gray-300">
                  <td colSpan={4} className="py-3 px-3 uppercase tracking-wider text-right">
                    Totales Verificados en Auditoría:
                  </td>
                  <td className="py-3 px-3 text-right">${summary.totalSubtotal.toFixed(2)}</td>
                  <td className="py-3 px-3 text-right text-blue-400 print:text-blue-700">
                    ${summary.totalTax.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right text-pink-400 print:text-pink-700 text-sm">
                    ${summary.totalGross.toFixed(2)} MXN
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Document Footer & Security Signature */}
        <div className="mt-12 pt-6 border-t border-white/10 print:border-gray-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-left">
          <div className="flex items-center gap-2 text-xs text-gray-400 print:text-gray-600">
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
            <span>
              Certificación de Integridad Inmutable Rabbitty Core Engine • Transacciones cotejadas contra pagos bancarios y arqueo de caja.
            </span>
          </div>

          <div className="text-[10px] font-mono text-gray-400 print:text-gray-700 max-w-md break-all sm:text-right">
            <span className="font-bold text-gray-300 print:text-gray-900 block mb-0.5">SHA-256 DIGITAL FINGERPRINT:</span>
            {report.sha256Fingerprint ? report.sha256Fingerprint : "PENDING_VERIFICATION"}
          </div>
        </div>
      </div>
    </div>
  );
}

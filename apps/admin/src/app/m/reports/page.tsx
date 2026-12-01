"use client";

import Link from "next/link";
import { ExternalLink, Loader2, ReceiptText, TrendingUp } from "lucide-react";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
  SectionTitle,
  StatCard,
  money,
  todayKey,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

export default function MobileReportsPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("reports");
  const today = todayKey();

  const branches = trpc.admin.getBranches.useQuery(undefined, { staleTime: 5 * 60_000 });
  const branchRows = branches.data ?? [];
  const branch =
    branchRows.find(
      (row) =>
        !String(row.name ?? "")
          .toLowerCase()
          .includes("sandbox") &&
        !String(row.name ?? "")
          .toLowerCase()
          .includes("entrenamiento"),
    ) ?? branchRows[0];
  const branchId = branch?.id ?? "";

  const trends = trpc.analytics.getSalesTrends.useQuery(
    { branchId, from: today, to: today },
    { enabled: enabled && Boolean(branchId) },
  );
  const topProducts = trpc.analytics.getTopProducts.useQuery(
    { branchId, from: today, to: today, limit: 6 },
    { enabled: enabled && Boolean(branchId) },
  );
  const paymentMethods = trpc.analytics.getPaymentMethods.useQuery(
    { branchId, from: today, to: today },
    { enabled: enabled && Boolean(branchId) },
  );

  if (!enabled) return <ModuleUnavailable label="Reportes" />;

  const loading = branches.isLoading || trends.isLoading;
  const error = branches.error || trends.error;
  const day = trends.data?.[0];
  const sales = Number(day?.totalSales ?? 0);
  const orderCount = Number(day?.orderCount ?? 0);
  const avgTicket = orderCount > 0 ? sales / orderCount : 0;
  const payments = paymentMethods.data ?? [];
  const paymentsTotal = payments.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);

  const refresh = () => {
    void branches.refetch();
    void trends.refetch();
    void topProducts.refetch();
    void paymentMethods.refetch();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] text-white/40">{branch?.name ?? "Sucursal"}</p>
          <p className="text-lg font-black">Reporte de hoy</p>
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={trends.isFetching}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[10px] font-bold text-white/70 active:scale-95 disabled:opacity-50"
        >
          {trends.isFetching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <TrendingUp className="h-3.5 w-3.5" />
          )}
          Actualizar
        </button>
      </div>

      {loading && <LoadingBlock label="Calculando ventas…" />}
      {error && <ErrorBlock message={error.message} onRetry={refresh} />}
      {!loading && !error && !branchId && (
        <EmptyState
          title="Sin sucursal asignada"
          hint="Abre el admin completo para revisar la configuración de sucursales."
          icon={<ReceiptText className="h-6 w-6 text-white/30" />}
        />
      )}

      {!loading && !error && branchId && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Ventas" value={money(sales)} tone="green" />
            <StatCard label="Órdenes" value={orderCount} />
            <StatCard label="Ticket" value={money(avgTicket)} />
          </div>

          <section>
            <SectionTitle>Métodos de pago</SectionTitle>
            {paymentMethods.error ? (
              <ErrorBlock
                message={paymentMethods.error.message}
                onRetry={() => void paymentMethods.refetch()}
              />
            ) : payments.length === 0 ? (
              <EmptyState title="Sin cobros hoy" hint="Cuando se registre un pago aparecerá aquí." />
            ) : (
              <MobileCard className="space-y-3 p-4">
                {payments.map((row) => {
                  const amount = Number(row.amount ?? 0);
                  const pct = paymentsTotal > 0 ? Math.round((amount / paymentsTotal) * 100) : 0;
                  return (
                    <div key={row.method}>
                      <div className="flex items-center justify-between text-[11px] font-bold text-white/70">
                        <span>{row.method}</span>
                        <span className="text-white">{money(amount)}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-pink-500"
                          style={{ width: `${Math.max(pct, 2)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </MobileCard>
            )}
          </section>

          <section>
            <SectionTitle>Productos más vendidos</SectionTitle>
            {topProducts.error ? (
              <ErrorBlock
                message={topProducts.error.message}
                onRetry={() => void topProducts.refetch()}
              />
            ) : topProducts.isLoading ? (
              <LoadingBlock label="Cargando productos…" />
            ) : (topProducts.data ?? []).length === 0 ? (
              <EmptyState title="Sin ventas de productos hoy" />
            ) : (
              <div className="space-y-2">
                {(topProducts.data ?? []).map((row) => (
                  <MobileCard key={`${row.name}-${row.category}`} className="flex items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-black text-white">{row.name}</p>
                      <p className="truncate text-[10px] text-white/40">
                        {row.category} · {row.quantity} vendidos
                      </p>
                    </div>
                    <p className="shrink-0 text-xs font-black text-white">{money(row.revenue)}</p>
                  </MobileCard>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <Link
        href="/reports"
        className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/70"
      >
        Reportes completos, cortes y exportación <ExternalLink className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

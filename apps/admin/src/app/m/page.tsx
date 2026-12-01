"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  ClipboardList,
  ExternalLink,
  Package,
  TrendingUp,
} from "lucide-react";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import { MOBILE_MODULES, moduleMeta } from "@/components/mobile/modules";
import {
  EmptyState,
  MobileCard,
  SectionTitle,
  StatCard,
  dayKey,
  money,
  todayKey,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

/**
 * Inicio del admin móvil.
 *
 * Es el launcher + resumen del día. No reutiliza la pantalla desktop: solo
 * consulta los tRPC existentes y muestra tarjetas compactas.
 */
export default function MobileAdminHome() {
  const data = useMobileAdmin();
  const modules = new Set(data.mobileModules);
  const today = todayKey();

  const branches = trpc.admin.getBranches.useQuery(undefined, { staleTime: 5 * 60_000 });
  const branchRows = branches.data ?? [];
  const branchId =
    (branchRows.find(
      (b) =>
        !String(b.name ?? "")
          .toLowerCase()
          .includes("sandbox") &&
        !String(b.name ?? "")
          .toLowerCase()
          .includes("entrenamiento"),
    ) ?? branchRows[0])?.id ?? "";

  const orders = trpc.kds.getOrders.useQuery(undefined, {
    enabled: modules.has("orders"),
    refetchInterval: 30_000,
  });
  const inventory = trpc.inventory.getItems.useQuery({}, { enabled: modules.has("inventory") });
  const reservations = trpc.reservations.list.useQuery({}, { enabled: modules.has("bookings") });
  const sales = trpc.analytics.getSalesTrends.useQuery(
    { branchId, from: today, to: today },
    { enabled: Boolean(branchId) && modules.has("reports") },
  );

  const activeOrders = (orders.data ?? []).filter((order) =>
    order.items.some((item) => item.status !== "SERVED"),
  );
  const lowStock = (inventory.data ?? []).filter((item) => item.stock <= item.minStock);
  const todayReservations = (reservations.data ?? []).filter(
    (reservation) => dayKey(reservation.reservationTime) === today,
  );
  const salesToday = sales.data?.[0];

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";

  const quickKeys = ["orders", "catalog", "inventory"].filter((key) => modules.has(key));
  const allKeys = data.mobileModules
    .filter((key) => key !== "home")
    .filter((key) => !(key === "services" && modules.has("catalog")));

  return (
    <div className="space-y-5">
      <section>
        <p className="text-[11px] font-bold text-white/40">{greeting}</p>
        <h1 className="mt-0.5 text-2xl font-black leading-tight">{data.business.name}</h1>
        <p className="mt-1 text-[11px] text-white/40">
          Respaldo móvil ·{" "}
          {data.tenantType === "LITE" ? "negocio LITE" : data.tenantType.toLowerCase()}
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3">
        {modules.has("orders") && (
          <StatCard
            label="Pedidos activos"
            value={orders.error ? "—" : orders.isLoading ? "…" : activeOrders.length}
            hint={orders.error ? "no se pudo cargar" : "comandas en curso"}
            tone={activeOrders.length > 0 ? "pink" : "default"}
          />
        )}
        {modules.has("reports") && (
          <StatCard
            label="Ventas de hoy"
            value={
              branches.error || sales.error
                ? "—"
                : !branchId
                  ? "—"
                  : sales.isLoading
                    ? "…"
                    : money(salesToday?.totalSales ?? 0)
            }
            hint={
              branches.error || sales.error
                ? "no se pudo cargar"
                : !branchId
                  ? "sin sucursal"
                  : `${salesToday?.orderCount ?? 0} órdenes`
            }
            tone="green"
          />
        )}
        {modules.has("inventory") && (
          <StatCard
            label="Stock bajo"
            value={inventory.error ? "—" : inventory.isLoading ? "…" : lowStock.length}
            hint={
              inventory.error
                ? "no se pudo cargar"
                : lowStock.length
                  ? "insumos por reponer"
                  : "todo en orden"
            }
            tone={lowStock.length ? "amber" : "default"}
          />
        )}
        {modules.has("bookings") && (
          <StatCard
            label="Reservas hoy"
            value={reservations.error ? "—" : reservations.isLoading ? "…" : todayReservations.length}
            hint={reservations.error ? "no se pudo cargar" : "agenda del día"}
          />
        )}
      </section>

      {quickKeys.length > 0 && (
        <section>
          <SectionTitle>Acciones rápidas</SectionTitle>
          <div className="grid grid-cols-1 gap-2">
            {quickKeys.map((key) => {
              const meta = moduleMeta(key);
              if (!meta) return null;
              return (
                <Link
                  key={key}
                  href={meta.href}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 active:bg-white/[0.08]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pink-500/15 text-pink-400">
                    <meta.Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-black text-white">{meta.label}</span>
                    <span className="block truncate text-[10px] text-white/40">{meta.hint}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-white/30" />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <SectionTitle>Todos los módulos</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          {allKeys.map((key) => {
            const meta = MOBILE_MODULES[key];
            if (!meta) return null;
            return (
              <Link
                key={key}
                href={meta.href}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 active:bg-white/[0.08]"
              >
                <meta.Icon className="h-5 w-5 text-pink-400" />
                <p className="mt-2 text-sm font-black text-white">{meta.label}</p>
                <p className="mt-0.5 text-[10px] leading-snug text-white/40">{meta.hint}</p>
              </Link>
            );
          })}
        </div>
        {allKeys.length === 0 && (
          <EmptyState
            title="Sin módulos habilitados"
            hint="Tu negocio aún no tiene módulos configurados. Abre el admin completo para revisarlo."
            icon={<Package className="h-6 w-6 text-white/30" />}
          />
        )}
      </section>

      {modules.has("bookings") && todayReservations.length > 0 && (
        <section>
          <SectionTitle
            action={
              <Link href="/m/bookings" className="text-[10px] font-bold text-pink-300">
                Ver todas
              </Link>
            }
          >
            Próximas reservas
          </SectionTitle>
          <div className="space-y-2">
            {todayReservations.slice(0, 3).map((reservation) => (
              <MobileCard key={reservation.id} className="p-3">
                <div className="flex items-center gap-3">
                  <CalendarCheck className="h-4 w-4 shrink-0 text-pink-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-black text-white">{reservation.customerName}</p>
                    <p className="text-[10px] text-white/40">
                      {new Date(reservation.reservationTime).toLocaleTimeString("es-MX", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · {reservation.partySize} personas
                    </p>
                  </div>
                </div>
              </MobileCard>
            ))}
          </div>
        </section>
      )}

      {modules.has("orders") && activeOrders.length > 0 && (
        <section>
          <SectionTitle
            action={
              <Link href="/m/orders" className="text-[10px] font-bold text-pink-300">
                Ver cola
              </Link>
            }
          >
            Cocina ahora
          </SectionTitle>
          <MobileCard className="p-3">
            <div className="flex items-center gap-3">
              <ClipboardList className="h-4 w-4 shrink-0 text-pink-400" />
              <p className="min-w-0 flex-1 text-xs font-bold text-white">
                {activeOrders.length} comandas activas
              </p>
              <Link href="/m/orders" className="text-[10px] font-black text-pink-300">
                Abrir
              </Link>
            </div>
          </MobileCard>
        </section>
      )}

      {modules.has("reports") && (
        <Link
          href="/m/reports"
          className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-xs font-bold text-emerald-300"
        >
          <TrendingUp className="h-4 w-4" /> Ver reporte del día
        </Link>
      )}

      <Link
        href="/"
        className="flex items-center justify-center gap-2 rounded-2xl bg-[#E91E63] px-4 py-3.5 text-sm font-black text-white active:scale-[0.99]"
      >
        Abrir admin completo <ExternalLink className="h-4 w-4" />
      </Link>

      <p className="pb-2 text-center text-[10px] leading-relaxed text-white/30">
        Admin móvil de respaldo · cambios sensibles siguen en el admin completo.
      </p>
    </div>
  );
}

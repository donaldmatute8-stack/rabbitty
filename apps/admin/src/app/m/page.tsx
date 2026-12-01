"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { trpc } from "../../lib/trpc-client";

/**
 * Fase 1: launcher móvil de back-office.
 *
 * No duplica operaciones: muestra los módulos que el servidor autorizó por
 * nicho/participación y enlaza al admin completo para lo que falte. El flag
 * y el guard viven en el layout de servidor.
 */

const MODULE_META: Record<string, { label: string; href: string; icon: string; hint: string }> = {
  home: { label: "Inicio", href: "/m", icon: "🏠", hint: "Resumen del negocio" },
  orders: { label: "Pedidos", href: "/kitchen", icon: "🧾", hint: "Pedidos y cocina" },
  catalog: { label: "Catálogo", href: "/menu", icon: "📋", hint: "Menú o servicios" },
  inventory: { label: "Inventario", href: "/inventory", icon: "📦", hint: "Stock y alertas" },
  staff: { label: "Staff", href: "/staff", icon: "👥", hint: "Equipo y turnos" },
  services: { label: "Servicios", href: "/menu", icon: "✂️", hint: "Servicios y precios" },
  bookings: { label: "Citas", href: "/reservations", icon: "📅", hint: "Agenda y reservas" },
  memberships: { label: "Membresías", href: "/memberships", icon: "🎟️", hint: "Miembros y planes" },
  clients: { label: "Clientes", href: "/marketing/audiences", icon: "🤝", hint: "Audiencias y CRM" },
  reports: { label: "Reportes", href: "/reports", icon: "📊", hint: "Ventas, citas, stock" },
  settings: { label: "Configuración", href: "/settings", icon: "⚙️", hint: "Horarios y pagos" },
};

export default function MobileAdminPage() {
  const capabilities = trpc.mobileAdmin.capabilities.useQuery(undefined, { retry: false });

  if (capabilities.isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 text-sm text-white/60">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando tu panel…
      </div>
    );
  }

  if (capabilities.error || !capabilities.data) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="text-lg font-black">Acceso no disponible</h1>
        <p className="text-sm text-white/60">
          {capabilities.error?.message || "No encontramos un negocio asociado a tu cuenta."}
        </p>
        <Link
          href="/"
          className="rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold text-white"
        >
          Abrir admin completo
        </Link>
      </div>
    );
  }

  const data = capabilities.data;
  const modules = data.mobileModules.filter((m) => MODULE_META[m]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-8 pt-[calc(var(--safe-top,0px)+20px)]">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-pink-400">
            Rabbitty Admin · Respaldo
          </p>
          <h1 className="mt-1 text-2xl font-black">{data.business.name}</h1>
          <p className="mt-1 text-xs text-white/50">
            {data.tenantType === "LITE" ? "Negocio LITE / sin POS" : data.tenantType} · Fase 1
          </p>
        </div>
        <Link
          href="/"
          className="flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] font-bold text-white/80"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Admin
        </Link>
      </header>

      <div className="mb-5 rounded-2xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-[11px] leading-relaxed text-amber-100">
        Modo respaldo: aquí ves lo que tu tipo de negocio puede operar. Para caja,
        terminales o acciones avanzadas usa el admin completo.
      </div>

      <div className="grid grid-cols-2 gap-3">
        {modules.map((key) => {
          const meta = MODULE_META[key];
          if (!meta) return null;
          return (
            <Link
              key={key}
              href={meta.href}
              className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition-colors active:bg-white/10"
            >
              <span className="text-2xl">{meta.icon}</span>
              <p className="mt-2 text-sm font-black text-white">{meta.label}</p>
              <p className="mt-0.5 text-[10px] leading-relaxed text-white/45">{meta.hint}</p>
            </Link>
          );
        })}
      </div>

      <Link
        href="/"
        className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-[#E91E63] px-4 py-3.5 text-sm font-black text-white"
      >
        Abrir admin completo <ExternalLink className="h-4 w-4" />
      </Link>

      <p className="mt-4 text-center text-[10px] leading-relaxed text-white/35">
        Fase 1 · solo lectura. Acciones sensibles se habilitan en la siguiente fase.
      </p>
    </div>
  );
}

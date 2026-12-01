"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ExternalLink, Loader2, MoreHorizontal, ShieldCheck } from "lucide-react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@rabbitty/api";
import { cn } from "@rabbitty/ui";
import { trpc } from "@/lib/trpc-client";
import { MOBILE_MODULES, MOBILE_NAV_KEYS } from "./modules";

export type MobileAdminData = inferRouterOutputs<AppRouter>["mobileAdmin"]["capabilities"];

const MobileAdminContext = createContext<MobileAdminData | null>(null);

export function useMobileAdmin(): MobileAdminData {
  const data = useContext(MobileAdminContext);
  if (!data) throw new Error("useMobileAdmin debe usarse dentro de MobileShell");
  return data;
}

const TITLES: Record<string, string> = {
  "/m": "Inicio",
  "/m/orders": "Pedidos",
  "/m/catalog": "Catálogo",
  "/m/inventory": "Inventario",
  "/m/team": "Equipo",
  "/m/clients": "Clientes",
  "/m/reports": "Reportes",
  "/m/bookings": "Reservas",
  "/m/settings": "Configuración",
  "/m/more": "Más",
};

function FullScreen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#07070B] px-6 text-center text-white">
      {children}
    </div>
  );
}

/**
 * ── Shell del admin móvil ──────────────────────────────────────────────────
 *
 * Reemplaza al sidebar/header de escritorio SOLO dentro de `/m`. Las páginas
 * del dashboard siguen intactas. El shell resuelve capacidades una vez y las
 * comparte por contexto con las pantallas hijas.
 */
export function MobileShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const capabilities = trpc.mobileAdmin.capabilities.useQuery(undefined, {
    retry: false,
    staleTime: 60_000,
  });

  if (capabilities.isLoading) {
    return (
      <FullScreen>
        <Loader2 className="h-6 w-6 animate-spin text-pink-400" />
        <p className="text-xs font-bold text-white/50">Cargando tu panel…</p>
      </FullScreen>
    );
  }

  if (capabilities.error || !capabilities.data) {
    return (
      <FullScreen>
        <ShieldCheck className="h-9 w-9 text-rose-400" />
        <p className="text-sm font-black">Acceso no disponible</p>
        <p className="max-w-xs text-[11px] leading-relaxed text-white/50">
          {capabilities.error?.message || "No encontramos un negocio asociado a tu cuenta."}
        </p>
        <Link
          href="/"
          className="mt-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white"
        >
          Abrir admin completo
        </Link>
      </FullScreen>
    );
  }

  const data = capabilities.data;
  const modules = new Set(data.mobileModules);
  const isRoot = pathname === "/m";
  const title = TITLES[pathname] ?? data.business.name;

  const nav = [
    ...MOBILE_NAV_KEYS.filter((key) => key === "home" || modules.has(key)).map((key) => ({
      key,
      href: MOBILE_MODULES[key].href,
      label: MOBILE_MODULES[key].label,
      Icon: MOBILE_MODULES[key].Icon,
    })),
    { key: "more", href: "/m/more", label: "Más", Icon: MoreHorizontal },
  ];

  return (
    <MobileAdminContext.Provider value={data}>
      <div className="min-h-dvh bg-[#07070B] text-white">
        <header
          className="sticky top-0 z-40 border-b border-white/5 bg-[#07070B]/95 backdrop-blur-md"
          style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        >
          <div className="mx-auto flex h-14 w-full max-w-md items-center gap-2 px-3">
            {isRoot ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/Ra.png" alt="" className="h-8 w-8 shrink-0 object-contain" />
            ) : (
              <Link
                href="/m"
                aria-label="Volver al inicio"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 active:scale-95"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-black leading-tight">{title}</p>
              <p className="truncate text-[10px] leading-tight text-white/40">
                {data.business.name} · Admin móvil
              </p>
            </div>
            <Link
              href="/"
              aria-label="Abrir admin completo"
              title="Abrir admin completo"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/60 active:scale-95"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-md px-4 pb-28 pt-4">{children}</main>

        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-white/5 bg-[#07070B]/95 backdrop-blur-md"
          style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
          aria-label="Navegación del admin móvil"
        >
          <div className="mx-auto flex w-full max-w-md items-stretch justify-around px-1 py-1">
            {nav.map(({ key, href, label, Icon }) => {
              const active = key === "more" ? pathname === "/m/more" : pathname === href;
              return (
                <Link
                  key={key}
                  href={href}
                  className={cn(
                    "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-bold transition-colors",
                    active ? "text-pink-400" : "text-white/40",
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </MobileAdminContext.Provider>
  );
}

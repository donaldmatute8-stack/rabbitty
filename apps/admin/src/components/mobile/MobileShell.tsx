"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  MapPin,
  MoreHorizontal,
  ShieldCheck,
} from "lucide-react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@rabbitty/api";
import { cn } from "@rabbitty/ui";
import { trpc } from "@/lib/trpc-client";
import { MOBILE_MODULES, MOBILE_NAV_KEYS } from "./modules";
import { Sheet } from "./ui";

export type MobileAdminData = inferRouterOutputs<AppRouter>["mobileAdmin"]["capabilities"];

type BranchOption = { id: string; name: string };

type BranchContextValue = {
  branches: BranchOption[];
  branchId: string;
  selectBranch: (id: string) => void;
  isLoading: boolean;
};

const MobileAdminContext = createContext<MobileAdminData | null>(null);
const MobileBranchContext = createContext<BranchContextValue | null>(null);

export function useMobileAdmin(): MobileAdminData {
  const data = useContext(MobileAdminContext);
  if (!data) throw new Error("useMobileAdmin debe usarse dentro de MobileShell");
  return data;
}

export function useMobileBranches(): BranchContextValue {
  const value = useContext(MobileBranchContext);
  if (!value) throw new Error("useMobileBranches debe usarse dentro de MobileShell");
  return value;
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
  "/m/memberships": "Membresías",
  "/m/settings": "Configuración",
  "/m/more": "Más",
};

function isProductionBranch(name: string | null | undefined): boolean {
  const value = String(name ?? "").toLowerCase();
  return !value.includes("sandbox") && !value.includes("entrenamiento") && !value.includes("prueba");
}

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
 * del dashboard siguen intactas. Resuelve capacidades y sucursales una vez y
 * las comparte por contexto con las pantallas hijas.
 *
 * Sucursal: la elección se guarda en `activeBranchId` (misma llave que el admin
 * de escritorio) y el provider de tRPC la manda como `x-branch-id`; el servidor
 * la valida contra el negocio de la sesión.
 */
export function MobileShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const utils = trpc.useUtils();
  const capabilities = trpc.mobileAdmin.capabilities.useQuery(undefined, {
    retry: false,
    staleTime: 60_000,
  });
  const branchesQuery = trpc.admin.getBranches.useQuery(undefined, {
    staleTime: 5 * 60_000,
  });

  const [branchId, setBranchId] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const branches: BranchOption[] = useMemo(
    () =>
      (branchesQuery.data ?? []).map((branch) => ({
        id: branch.id,
        name: branch.name,
      })),
    [branchesQuery.data],
  );
  const defaultBranch = useMemo(
    () => branches.find((branch) => isProductionBranch(branch.name)) ?? branches[0],
    [branches],
  );

  useEffect(() => {
    if (branches.length === 0) return;
    if (branchId && branches.some((branch) => branch.id === branchId)) return;

    let saved: string | null = null;
    try {
      saved = localStorage.getItem("activeBranchId");
    } catch {
      saved = null;
    }
    const next =
      saved && branches.some((branch) => branch.id === saved)
        ? saved
        : defaultBranch?.id ?? branches[0].id;
    setBranchId(next);
    try {
      localStorage.setItem("activeBranchId", next);
    } catch {
      // localStorage bloqueado: la sesión sigue con la sucursal del servidor
    }
  }, [branches, branchId, defaultBranch?.id]);

  const selectBranch = (id: string) => {
    try {
      localStorage.setItem("activeBranchId", id);
    } catch {
      // sin persistencia, pero la vista cambia en esta sesión
    }
    setBranchId(id);
    setPickerOpen(false);
    // El header x-branch-id se lee al construir cada request: invalidar basta
    // para que todas las pantallas vuelvan a consultar con la sucursal elegida.
    void utils.invalidate();
  };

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
  const selectedBranch = branches.find((branch) => branch.id === branchId);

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
      <MobileBranchContext.Provider
        value={{
          branches,
          branchId,
          selectBranch,
          isLoading: branchesQuery.isLoading,
        }}
      >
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

            {branches.length > 1 && (
              <div className="mx-auto w-full max-w-md px-3 pb-2">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="flex w-full items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-left text-[10px] font-bold text-white/60 active:scale-[0.99]"
                >
                  <MapPin className="h-3 w-3 shrink-0 text-pink-400" />
                  <span className="min-w-0 flex-1 truncate">
                    {selectedBranch?.name ?? "Elegir sucursal"}
                  </span>
                  <ChevronDown className="h-3 w-3 shrink-0 text-white/30" />
                </button>
              </div>
            )}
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

          <Sheet open={pickerOpen} title="Elegir sucursal" onClose={() => setPickerOpen(false)}>
            <div className="space-y-2">
              {branches.map((branch) => {
                const active = branch.id === branchId;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => selectBranch(branch.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left active:scale-[0.99]",
                      active
                        ? "border-pink-500/40 bg-pink-500/10"
                        : "border-white/10 bg-white/[0.03]",
                    )}
                  >
                    <MapPin
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-pink-300" : "text-white/30",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-black text-white">
                        {branch.name}
                      </span>
                      {isProductionBranch(branch.name) ? (
                        <span className="text-[10px] text-emerald-300/80">Producción</span>
                      ) : (
                        <span className="text-[10px] text-amber-300/80">Sandbox / entrenamiento</span>
                      )}
                    </span>
                    {active && <Check className="h-4 w-4 shrink-0 text-pink-300" />}
                  </button>
                );
              })}
              <p className="pt-1 text-center text-[10px] leading-relaxed text-white/30">
                La sucursal aplica a pedidos, catálogo, inventario y reportes. El servidor valida
                que pertenezca a tu negocio.
              </p>
            </div>
          </Sheet>
        </div>
      </MobileBranchContext.Provider>
    </MobileAdminContext.Provider>
  );
}

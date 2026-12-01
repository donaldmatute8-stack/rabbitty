"use client";

import Link from "next/link";
import { ChevronRight, ExternalLink, LogOut, ShieldCheck } from "lucide-react";
import { signOut } from "next-auth/react";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import { MOBILE_MODULES } from "@/components/mobile/modules";
import { Badge, MobileCard, SectionTitle } from "@/components/mobile/ui";

export default function MobileMorePage() {
  const data = useMobileAdmin();
  const modules = new Set(data.mobileModules);
  const keys = data.mobileModules.filter((key) => key !== "home");

  const logout = async () => {
    try {
      await signOut({ redirect: false });
    } catch {
      // aunque falle el cierre remoto, salimos de la sesión local
    }
    window.location.href = "/login";
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] text-white/40">Acceso móvil de respaldo</p>
        <h1 className="text-xl font-black">{data.business.name}</h1>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone="pink">{data.tenantType}</Badge>
          <Badge tone="default">{data.roleScope}</Badge>
          <Badge tone="cyan">step-up: {data.stepUp}</Badge>
        </div>
      </div>

      <section>
        <SectionTitle>Módulos</SectionTitle>
        <div className="space-y-2">
          {keys.map((key) => {
            const meta = MOBILE_MODULES[key];
            if (!meta) return null;
            return (
              <Link
                key={key}
                href={meta.href}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 active:bg-white/[0.08]"
              >
                <meta.Icon className="h-4 w-4 shrink-0 text-pink-400" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-black text-white">{meta.label}</span>
                  <span className="block truncate text-[10px] text-white/40">{meta.hint}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-white/25" />
              </Link>
            );
          })}
          {keys.length === 0 && (
            <MobileCard className="text-xs text-white/50">Sin módulos habilitados.</MobileCard>
          )}
        </div>
      </section>

      <section>
        <SectionTitle>Admin completo</SectionTitle>
        <Link
          href="/"
          className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-bold text-white/80 active:bg-white/[0.08]"
        >
          <span className="flex items-center gap-2">
            <ExternalLink className="h-4 w-4 text-white/50" /> Abrir el dashboard de escritorio
          </span>
          <ChevronRight className="h-4 w-4 text-white/25" />
        </Link>
      </section>

      <section>
        <SectionTitle>Sesión</SectionTitle>
        <MobileCard className="space-y-2 p-4">
          <p className="flex items-center gap-2 text-[11px] font-bold text-white/70">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Sesión del admin (misma cuenta)
          </p>
          <p className="text-[10px] leading-relaxed text-white/40">
            El admin móvil usa tu sesión existente. Acciones sensibles siguen requiriendo el admin
            completo.
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 text-[11px] font-black text-rose-300 active:scale-95"
          >
            <LogOut className="h-4 w-4" /> Cerrar sesión
          </button>
        </MobileCard>
      </section>

      <p className="pb-2 text-center text-[10px] leading-relaxed text-white/30">
        Rabbitty Admin móvil · {modules.size} módulos habilitados
      </p>
    </div>
  );
}

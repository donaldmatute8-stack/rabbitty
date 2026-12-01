"use client";

import Link from "next/link";
import { ExternalLink, KeyRound, MapPin, ShieldCheck, Store } from "lucide-react";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  Badge,
  ErrorBlock,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
  SectionTitle,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

const DAYS = ["L", "M", "M", "J", "V", "S", "D"];

export default function MobileSettingsPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("settings");

  const profile = trpc.settings.getBusinessProfile.useQuery(undefined, { enabled });
  const participation = trpc.settings.getParticipationModel.useQuery(undefined, { enabled });
  const security = trpc.settings.getSecuritySettings.useQuery(undefined, { enabled });

  if (!enabled) return <ModuleUnavailable label="Configuración" />;

  const business = profile.data?.business;
  const activeDays = (() => {
    const raw: unknown = business?.activeDays;
    if (Array.isArray(raw)) return raw.filter((value): value is number => typeof value === "number");
    try {
      const parsed = JSON.parse(String(raw ?? "[]"));
      return Array.isArray(parsed)
        ? parsed.filter((value): value is number => typeof value === "number")
        : [];
    } catch {
      return [];
    }
  })();

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] text-white/40">Negocio y seguridad</p>
        <p className="text-lg font-black">{business?.name ?? data.business.name}</p>
      </div>

      {profile.isLoading && <LoadingBlock label="Cargando configuración…" />}
      {profile.error && (
        <ErrorBlock message={profile.error.message} onRetry={() => void profile.refetch()} />
      )}

      {business && (
        <section>
          <SectionTitle>Negocio</SectionTitle>
          <MobileCard className="space-y-3 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Store className="h-4 w-4 text-pink-400" />
              {business.name}
              <Badge tone="pink">{participation.data?.model ?? "POS"}</Badge>
            </div>
            {business.category && (
              <p className="text-[11px] text-white/50">{business.category}</p>
            )}
            {business.address && (
              <p className="flex items-start gap-1.5 text-[11px] leading-snug text-white/50">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {business.address}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-white/60">
              <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1">
                {business.startTime ?? "—"} – {business.endTime ?? "—"}
              </span>
              <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1">
                {business.timezone ?? "America/Mexico_City"}
              </span>
              <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-1">
                {Number(business.rewardPercentage ?? 0)}% Bunz
              </span>
            </div>
            <div className="flex gap-1">
              {DAYS.map((label, index) => {
                const active = activeDays.includes(index + 1);
                return (
                  <span
                    key={`${label}-${index}`}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg text-[10px] font-black ${
                      active ? "bg-pink-500/20 text-pink-300" : "bg-white/5 text-white/25"
                    }`}
                  >
                    {label}
                  </span>
                );
              })}
            </div>
          </MobileCard>
        </section>
      )}

      <section>
        <SectionTitle>Seguridad de tu cuenta</SectionTitle>
        {security.isLoading && <LoadingBlock label="Cargando seguridad…" />}
        {security.error && (
          <ErrorBlock message={security.error.message} onRetry={() => void security.refetch()} />
        )}
        {security.data && (
          <MobileCard className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-[11px] font-bold text-white/70">
                <ShieldCheck className="h-4 w-4 text-emerald-400" /> 2FA (TOTP)
              </p>
              <Badge tone={security.data.totpEnabled ? "green" : "amber"}>
                {security.data.totpEnabled ? "Activo" : "Inactivo"}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-[11px] font-bold text-white/70">
                <KeyRound className="h-4 w-4 text-cyan-400" /> Passkeys
              </p>
              <Badge tone={security.data.passkeys.length > 0 ? "green" : "default"}>
                {security.data.passkeys.length}
              </Badge>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-bold text-white/70">Sesiones de confianza</p>
              <Badge tone="default">{security.data.trustedSessionsCount}</Badge>
            </div>
          </MobileCard>
        )}
      </section>

      <section>
        <SectionTitle>Acciones avanzadas</SectionTitle>
        <div className="space-y-2">
          {[
            { href: "/settings?tab=business", label: "Datos, horarios y módulos" },
            { href: "/settings?tab=security", label: "Seguridad, passkeys y sesiones" },
            { href: "/settings?tab=payments", label: "Pagos y Stripe" },
            { href: "/settings/billing", label: "Facturación y plan" },
          ].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-bold text-white/80 active:bg-white/[0.08]"
            >
              {link.label}
              <ExternalLink className="h-3.5 w-3.5 text-white/30" />
            </Link>
          ))}
        </div>
      </section>

      <p className="pb-2 text-center text-[10px] leading-relaxed text-white/30">
        Los cambios de configuración se hacen en el admin completo para conservar validaciones y
        auditoría.
      </p>
    </div>
  );
}

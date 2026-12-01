"use client";

import Link from "next/link";
import { ExternalLink, UsersRound } from "lucide-react";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  ErrorBlock,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
  SectionTitle,
  StatCard,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

export default function MobileClientsPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("clients");
  const counts = trpc.crm.getMyAudienceCounts.useQuery(undefined, { enabled });

  if (!enabled) return <ModuleUnavailable label="Clientes" />;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] text-white/40">Audiencia del negocio</p>
        <p className="text-lg font-black">{counts.data?.total ?? 0} clientes</p>
      </div>

      {counts.isLoading && <LoadingBlock label="Cargando audiencia…" />}
      {counts.error && (
        <ErrorBlock message={counts.error.message} onRetry={() => void counts.refetch()} />
      )}

      {counts.data && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="VIP" value={counts.data.vip} hint="mayor gasto" tone="pink" />
            <StatCard label="Recurrentes" value={counts.data.recurrent} hint="vuelven seguido" />
            <StatCard label="Nuevos" value={counts.data.new} hint="primera visita" tone="green" />
            <StatCard
              label="En riesgo"
              value={counts.data.churnRisk}
              hint="sin volver"
              tone={counts.data.churnRisk > 0 ? "amber" : "default"}
            />
          </div>

          <section>
            <SectionTitle>Marketing</SectionTitle>
            <MobileCard className="p-4">
              <p className="text-xs font-bold text-white">
                {counts.data.marketingConsents} con consentimiento
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-white/40">
                Solo los clientes con consentimiento pueden recibir campañas. Las audiencias y
                automatizaciones se editan en el admin completo.
              </p>
            </MobileCard>
          </section>
        </>
      )}

      <Link
        href="/marketing/audiences"
        className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/70"
      >
        <UsersRound className="h-3.5 w-3.5" /> Gestionar audiencias en el admin
        <ExternalLink className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

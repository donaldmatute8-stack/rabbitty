"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Search, Ticket, Users } from "lucide-react";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  Badge,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
  SectionTitle,
  StatCard,
  inputClass,
  money,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

const STATUS: Record<string, { label: string; tone: "default" | "green" | "amber" | "red" | "cyan" }> = {
  ACTIVE: { label: "Activa", tone: "green" },
  PAST_DUE: { label: "Pago vencido", tone: "amber" },
  CANCELLED: { label: "Cancelada", tone: "red" },
  EXPIRED: { label: "Expirada", tone: "default" },
  PENDING: { label: "Pendiente", tone: "amber" },
};

const INTERVAL: Record<string, string> = {
  MONTHLY: "mes",
  QUARTERLY: "trimestre",
  SEMIANNUAL: "semestre",
  ANNUAL: "año",
  ONE_TIME: "pago único",
};

export default function MobileMembershipsPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("memberships");
  const businessId = data.business.id;

  const [search, setSearch] = useState("");

  const plans = trpc.memberships.listPlansAdmin.useQuery(
    { businessId },
    { enabled },
  );
  const members = trpc.memberships.listMembers.useQuery(
    { businessId },
    { enabled },
  );

  const activeMembers = useMemo(
    () => (members.data ?? []).filter((member) => member.status === "ACTIVE").length,
    [members.data],
  );

  if (!enabled) return <ModuleUnavailable label="Membresías" />;

  const query = search.trim().toLowerCase();
  const filteredMembers = (members.data ?? []).filter((member) =>
    query
      ? `${member.memberName} ${member.memberEmail ?? ""} ${member.planName}`
          .toLowerCase()
          .includes(query)
      : true,
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] text-white/40">Planes y miembros</p>
        <p className="text-lg font-black">{plans.data?.length ?? 0} planes</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Miembros activos" value={activeMembers} hint="suscripciones vigentes" tone="pink" />
        <StatCard
          label="Total registros"
          value={members.data?.length ?? 0}
          hint="incluye cortesías y bajas"
        />
      </div>

      <section>
        <SectionTitle>Planes</SectionTitle>
        {plans.isLoading && <LoadingBlock label="Cargando planes…" />}
        {plans.error && (
          <ErrorBlock message={plans.error.message} onRetry={() => void plans.refetch()} />
        )}
        {!plans.isLoading && !plans.error && (plans.data ?? []).length === 0 && (
          <EmptyState
            title="Sin planes creados"
            hint="Crea y publica planes desde el admin completo."
            icon={<Ticket className="h-6 w-6 text-white/30" />}
          />
        )}
        <div className="space-y-2">
          {(plans.data ?? []).map(({ plan, versions, activeMembers: planMembers }) => {
            const current = versions[0];
            const published = Boolean(current?.isPublished);
            return (
              <MobileCard key={plan.id} className="p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black text-white">{plan.name}</p>
                    <p className="mt-0.5 text-[10px] text-white/40">
                      {current
                        ? `${money(current.priceFiat)} / ${INTERVAL[current.billingInterval] ?? current.billingInterval}`
                        : "Sin versión"}
                      {" · "}
                      {planMembers} {planMembers === 1 ? "miembro" : "miembros"}
                    </p>
                  </div>
                  <Badge tone={published ? "green" : "amber"}>
                    {published ? "Publicado" : "Borrador"}
                  </Badge>
                </div>
                {plan.description && (
                  <p className="mt-2 line-clamp-2 text-[10px] leading-snug text-white/50">
                    {plan.description}
                  </p>
                )}
              </MobileCard>
            );
          })}
        </div>
      </section>

      <section>
        <SectionTitle>Miembros</SectionTitle>
        <div className="relative mb-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar miembro o plan"
            className={`${inputClass} pl-9`}
          />
        </div>

        {members.isLoading && <LoadingBlock label="Cargando miembros…" />}
        {members.error && (
          <ErrorBlock message={members.error.message} onRetry={() => void members.refetch()} />
        )}
        {!members.isLoading && !members.error && filteredMembers.length === 0 && (
          <EmptyState
            title="Sin miembros"
            hint="Las altas y cortesías se gestionan desde el admin completo."
            icon={<Users className="h-6 w-6 text-white/30" />}
          />
        )}

        <div className="space-y-2">
          {filteredMembers.slice(0, 40).map((member) => {
            const status = STATUS[member.status] ?? { label: member.status, tone: "default" as const };
            return (
              <MobileCard key={member.id} className="p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-black text-white">{member.memberName}</p>
                    <p className="truncate text-[10px] text-white/40">
                      {member.planName}
                      {member.memberEmail ? ` · ${member.memberEmail}` : ""}
                    </p>
                    {member.currentPeriodEnd && (
                      <p className="mt-1 text-[10px] text-white/35">
                        {member.cancelAtPeriodEnd ? "Termina" : "Renueva"}:{" "}
                        {new Date(member.currentPeriodEnd).toLocaleDateString("es-MX")}
                      </p>
                    )}
                  </div>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </div>
              </MobileCard>
            );
          })}
        </div>
        {filteredMembers.length > 40 && (
          <p className="mt-2 text-center text-[10px] text-white/30">
            Mostrando 40 de {filteredMembers.length}. Usa el admin para el listado completo.
          </p>
        )}
      </section>

      <Link
        href="/memberships"
        className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/70"
      >
        Crear planes, cortesías y cobros en el admin <ExternalLink className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

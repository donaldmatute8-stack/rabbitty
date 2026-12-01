"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, KeyRound, Users } from "lucide-react";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  Badge,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Administrador",
  MANAGER: "Gerente",
  CASHIER: "Cajero",
  WAITER: "Mesero",
};

export default function MobileTeamPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("staff");
  const [showInactive, setShowInactive] = useState(false);

  const staff = trpc.staff.getStaff.useQuery({}, { enabled });

  if (!enabled) return <ModuleUnavailable label="Equipo" />;

  const rows = (staff.data ?? []).filter((person) => (showInactive ? true : person.isActive));
  const activeCount = (staff.data ?? []).filter((person) => person.isActive).length;
  const inactiveCount = (staff.data ?? []).filter((person) => !person.isActive).length;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] text-white/40">Personal de la sucursal</p>
          <p className="text-lg font-black">{activeCount} activos</p>
        </div>
        <button
          type="button"
          onClick={() => setShowInactive((prev) => !prev)}
          className={`rounded-xl border px-3 py-2 text-[10px] font-bold active:scale-95 ${
            showInactive
              ? "border-pink-500/40 bg-pink-500/15 text-pink-300"
              : "border-white/10 bg-white/5 text-white/60"
          }`}
        >
          {showInactive ? "Ocultar inactivos" : `Ver inactivos (${inactiveCount})`}
        </button>
      </div>

      {staff.isLoading && <LoadingBlock label="Cargando equipo…" />}
      {staff.error && <ErrorBlock message={staff.error.message} onRetry={() => void staff.refetch()} />}

      {!staff.isLoading && !staff.error && rows.length === 0 && (
        <EmptyState
          title="Sin personal registrado"
          hint="Alta de empleados, PIN y permisos se administran desde el admin completo."
          icon={<Users className="h-6 w-6 text-white/30" />}
        />
      )}

      <div className="space-y-2">
        {rows.map((person) => (
          <MobileCard key={person.id} className="p-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pink-500/15 text-sm font-black text-pink-300">
                {person.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black text-white">{person.name}</p>
                <p className="truncate text-[10px] text-white/40">{person.email}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone={person.role === "ADMIN" || person.role === "MANAGER" ? "pink" : "default"}>
                    {ROLE_LABEL[person.role] ?? person.role}
                  </Badge>
                  {!person.isActive && <Badge tone="red">Inactivo</Badge>}
                  {person.hasPin && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                      <KeyRound className="h-3 w-3" /> PIN
                    </span>
                  )}
                </div>
              </div>
            </div>
          </MobileCard>
        ))}
      </div>

      <Link
        href="/staff"
        className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/70"
      >
        Editar personal y roles en el admin <ExternalLink className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, ExternalLink, Loader2, Phone } from "lucide-react";
import { toast } from "@rabbitty/ui";
import { useMobileAdmin } from "@/components/mobile/MobileShell";
import {
  Badge,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  MobileCard,
  ModuleUnavailable,
  addDaysKey,
  dayKey,
  timeShort,
} from "@/components/mobile/ui";
import { trpc } from "@/lib/trpc-client";

type Range = "today" | "tomorrow" | "all";

const STATUS: Record<string, { label: string; tone: "default" | "green" | "amber" | "red" | "cyan" }> = {
  PENDING: { label: "Pendiente", tone: "amber" },
  CONFIRMED: { label: "Confirmada", tone: "green" },
  CANCELLED: { label: "Cancelada", tone: "red" },
  COMPLETED: { label: "Completada", tone: "cyan" },
};

export default function MobileBookingsPage() {
  const data = useMobileAdmin();
  const enabled = data.mobileModules.includes("bookings");
  const utils = trpc.useUtils();
  const [range, setRange] = useState<Range>("today");
  const [busyId, setBusyId] = useState<string | null>(null);

  const reservations = trpc.reservations.list.useQuery({}, { enabled });

  const updateStatus = trpc.reservations.updateStatus.useMutation({
    onSuccess: async () => {
      await utils.reservations.list.invalidate();
      toast.success("Reserva actualizada");
    },
    onError: (error) => toast.error(error.message),
  });

  if (!enabled) return <ModuleUnavailable label="Reservas" />;

  const targetKey = range === "today" ? addDaysKey(0) : range === "tomorrow" ? addDaysKey(1) : null;
  const rows = (reservations.data ?? [])
    .filter((row) => (targetKey ? dayKey(row.reservationTime) === targetKey : true))
    .sort((a, b) => new Date(a.reservationTime).getTime() - new Date(b.reservationTime).getTime());

  const setStatus = (id: string, status: "CONFIRMED" | "CANCELLED") => {
    setBusyId(id);
    updateStatus.mutate({ id, status }, { onSettled: () => setBusyId(null) });
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] text-white/40">Agenda de reservaciones</p>
        <p className="text-lg font-black">{rows.length} reservas</p>
      </div>

      <div className="flex gap-2">
        {(
          [
            ["today", "Hoy"],
            ["tomorrow", "Mañana"],
            ["all", "Todas"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setRange(key)}
            className={`flex-1 rounded-xl border px-3 py-2 text-[11px] font-bold ${
              range === key
                ? "border-pink-500/40 bg-pink-500/15 text-pink-300"
                : "border-white/10 bg-white/5 text-white/60"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {reservations.isLoading && <LoadingBlock label="Cargando reservas…" />}
      {reservations.error && (
        <ErrorBlock message={reservations.error.message} onRetry={() => void reservations.refetch()} />
      )}

      {!reservations.isLoading && !reservations.error && rows.length === 0 && (
        <EmptyState
          title="Sin reservas en este rango"
          hint="Las reservas nuevas aparecen aquí; también puedes crearlas desde el admin completo."
          icon={<CalendarCheck className="h-6 w-6 text-white/30" />}
        />
      )}

      <div className="space-y-2">
        {rows.map((row) => {
          const status = STATUS[row.status] ?? { label: row.status, tone: "default" as const };
          const canAct = row.status === "PENDING" || row.status === "CONFIRMED";
          return (
            <MobileCard key={row.id} className="p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-black text-white">{row.customerName}</p>
                  <p className="mt-0.5 text-[10px] text-white/40">
                    {dayKey(row.reservationTime) === addDaysKey(0) ? "Hoy" : dayKey(row.reservationTime)}
                    {" · "}
                    {timeShort(row.reservationTime)} · {row.partySize} personas
                  </p>
                  {row.customerPhone && (
                    <a
                      href={`tel:${row.customerPhone}`}
                      className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-cyan-300"
                    >
                      <Phone className="h-3 w-3" /> {row.customerPhone}
                    </a>
                  )}
                  {row.notes && (
                    <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-white/50">{row.notes}</p>
                  )}
                </div>
                <Badge tone={status.tone}>{status.label}</Badge>
              </div>

              {canAct && (
                <div className="mt-3 flex gap-2">
                  {row.status === "PENDING" && (
                    <button
                      type="button"
                      onClick={() => setStatus(row.id, "CONFIRMED")}
                      disabled={busyId === row.id}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[10px] font-black text-emerald-300 active:scale-95 disabled:opacity-40"
                    >
                      {busyId === row.id && <Loader2 className="h-3 w-3 animate-spin" />}
                      Confirmar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStatus(row.id, "CANCELLED")}
                    disabled={busyId === row.id}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[10px] font-black text-rose-300 active:scale-95 disabled:opacity-40"
                  >
                    {busyId === row.id && <Loader2 className="h-3 w-3 animate-spin" />}
                    Cancelar
                  </button>
                </div>
              )}
            </MobileCard>
          );
        })}
      </div>

      <Link
        href="/reservations"
        className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/70"
      >
        Calendario y edición completa <ExternalLink className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

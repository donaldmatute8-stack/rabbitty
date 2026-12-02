"use client";

import { useState } from "react";
import { CalendarPlus, Loader2, MapPin, Trash2, Users, X } from "lucide-react";
import { toast } from "@rabbitty/ui";
import { trpc } from "@/lib/trpc-client";
import { dateTimeInput, fmtDateTime, toIso, type RoadmapEvent } from "./types";

type EventStatus = "PLANNED" | "CONFIRMED" | "DONE" | "CANCELLED";

const STATUS_LABEL: Record<string, string> = {
  PLANNED: "Planeado",
  CONFIRMED: "Confirmado",
  DONE: "Hecho",
  CANCELLED: "Cancelado",
};

const STATUS_CLASS: Record<string, string> = {
  PLANNED: "border-white/10 bg-white/5 text-white/60",
  CONFIRMED: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  DONE: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
  CANCELLED: "border-rose-500/30 bg-rose-500/10 text-rose-300",
};

export function RoadmapAgenda({ events }: { events: RoadmapEvent[] }) {
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState<RoadmapEvent | "new" | null>(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    startsAt: "",
    endsAt: "",
    attendees: "",
    location: "",
    status: "PLANNED" as EventStatus,
  });

  const openNew = () => {
    setForm({
      title: "",
      description: "",
      startsAt: dateTimeInput(new Date()),
      endsAt: "",
      attendees: "",
      location: "",
      status: "PLANNED",
    });
    setEditing("new");
  };

  const openEdit = (event: RoadmapEvent) => {
    setForm({
      title: event.title,
      description: event.description ?? "",
      startsAt: dateTimeInput(event.startsAt),
      endsAt: dateTimeInput(event.endsAt),
      attendees: Array.isArray(event.attendees) ? (event.attendees as string[]).join(", ") : "",
      location: event.location ?? "",
      status: (event.status as EventStatus) ?? "PLANNED",
    });
    setEditing(event);
  };

  const save = trpc.roadmap.upsertEvent.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
      toast.success("Agenda actualizada");
      setEditing(null);
    },
    onError: (error) => toast.error(error.message),
  });

  const remove = trpc.roadmap.deleteEvent.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
      toast.success("Evento eliminado");
      setEditing(null);
    },
    onError: (error) => toast.error(error.message),
  });

  const submit = () => {
    if (form.title.trim().length < 2 || !form.startsAt) {
      toast.error("Título y fecha de inicio son obligatorios");
      return;
    }
    save.mutate({
      id: editing && editing !== "new" ? editing.id : undefined,
      title: form.title.trim(),
      description: form.description.trim() || null,
      startsAt: toIso(form.startsAt) ?? form.startsAt,
      endsAt: toIso(form.endsAt),
      attendees: form.attendees
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
        .slice(0, 30),
      location: form.location.trim() || null,
      status: form.status,
    });
  };

  const now = Date.now();
  const upcoming = events
    .filter((event) => new Date(event.startsAt).getTime() >= now - 12 * 60 * 60 * 1000)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const past = events
    .filter((event) => new Date(event.startsAt).getTime() < now - 12 * 60 * 60 * 1000)
    .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());

  const input =
    "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/25 focus:border-pink-500/60";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white">Agenda interna</h2>
          <p className="text-xs text-white/40">Solo visible para el equipo con acceso al roadmap.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="flex items-center gap-1.5 rounded-xl bg-[#E91E63] px-3 py-2 text-xs font-black text-white"
        >
          <CalendarPlus className="h-3.5 w-3.5" /> Nuevo evento
        </button>
      </div>

      <section>
        <p className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-white/35">Próximos</p>
        {upcoming.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-white/35">
            Sin eventos próximos. Crea el primero.
          </p>
        ) : (
          <div className="space-y-2">
            {upcoming.map((event) => (
              <button
                key={event.id}
                type="button"
                onClick={() => openEdit(event)}
                className="flex w-full items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-black text-white">{event.title}</p>
                    <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black ${STATUS_CLASS[event.status] ?? STATUS_CLASS.PLANNED}`}>
                      {STATUS_LABEL[event.status] ?? event.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-white/45">{fmtDateTime(event.startsAt)}</p>
                  {event.location && (
                    <p className="mt-1 flex items-center gap-1 text-[10px] text-white/35">
                      <MapPin className="h-3 w-3" /> {event.location}
                    </p>
                  )}
                  {Array.isArray(event.attendees) && event.attendees.length > 0 && (
                    <p className="mt-1 flex items-center gap-1 text-[10px] text-white/35">
                      <Users className="h-3 w-3" /> {(event.attendees as string[]).join(", ")}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section>
          <p className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-white/35">Pasados</p>
          <div className="space-y-2 opacity-70">
            {past.slice(0, 10).map((event) => (
              <button
                key={event.id}
                type="button"
                onClick={() => openEdit(event)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold text-white/70">{event.title}</span>
                  <span className="block text-[10px] text-white/35">{fmtDateTime(event.startsAt)}</span>
                </span>
                <span className="shrink-0 text-[9px] font-black text-white/30">
                  {STATUS_LABEL[event.status] ?? event.status}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {editing && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/75 px-4 py-8 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-[#101017] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">
                  {editing === "new" ? "Nuevo evento" : "Editar evento"}
                </p>
                <p className="mt-1 text-xs text-white/40">Agenda de Marco y colaboradores internos.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/60"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <input
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                className={input}
                placeholder="Título del evento"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Inicio</span>
                  <input
                    type="datetime-local"
                    value={form.startsAt}
                    onChange={(event) => setForm((prev) => ({ ...prev, startsAt: event.target.value }))}
                    className={input}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Fin</span>
                  <input
                    type="datetime-local"
                    value={form.endsAt}
                    onChange={(event) => setForm((prev) => ({ ...prev, endsAt: event.target.value }))}
                    className={input}
                  />
                </label>
              </div>
              <input
                value={form.location}
                onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
                className={input}
                placeholder="Lugar o enlace"
              />
              <input
                value={form.attendees}
                onChange={(event) => setForm((prev) => ({ ...prev, attendees: event.target.value }))}
                className={input}
                placeholder="Asistentes separados por coma"
              />
              <textarea
                value={form.description}
                onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                className={`${input} min-h-24`}
                placeholder="Notas o agenda del evento"
              />
              <select
                value={form.status}
                onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value as EventStatus }))}
                className={input}
              >
                {(["PLANNED", "CONFIRMED", "DONE", "CANCELLED"] as const).map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABEL[status]}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5 flex items-center justify-between gap-2">
              {editing !== "new" ? (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("¿Eliminar este evento?")) remove.mutate({ id: editing.id });
                  }}
                  disabled={remove.isPending}
                  className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-white/70"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={submit}
                  disabled={save.isPending}
                  className="flex items-center gap-2 rounded-xl bg-[#E91E63] px-4 py-2 text-xs font-black text-white disabled:opacity-40"
                >
                  {save.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Guardar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

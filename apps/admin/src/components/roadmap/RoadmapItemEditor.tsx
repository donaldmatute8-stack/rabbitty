"use client";

import { useState } from "react";
import { Loader2, Trash2, X } from "lucide-react";
import { toast } from "@rabbitty/ui";
import { trpc } from "@/lib/trpc-client";
import { dateInput, toIso, type RoadmapItem } from "./types";

type ItemType = "workstream" | "milestone" | "task";

const STATUS_OPTIONS = ["PLANNED", "IN_PROGRESS", "BLOCKED", "DONE", "PAUSED"] as const;
const PRIORITY_OPTIONS = ["", "P0", "P1", "P2", "P3"] as const;

export function RoadmapItemEditor({
  item,
  type,
  parent,
  onClose,
}: {
  item?: RoadmapItem | null;
  type: ItemType;
  parent?: RoadmapItem | null;
  onClose: () => void;
}) {
  const utils = trpc.useUtils();
  const [form, setForm] = useState({
    title: item?.title ?? "",
    summary: item?.summary ?? "",
    detail: item?.detail ?? "",
    status: item?.status ?? "PLANNED",
    priority: item?.priority ?? "",
    owner: item?.owner ?? "",
    startDate: dateInput(item?.startDate),
    dueDate: dateInput(item?.dueDate),
    isPublic: item?.isPublic ?? true,
    sortOrder: String(item?.sortOrder ?? 0),
    tags: Array.isArray(item?.tags) ? (item.tags as string[]).join(", ") : "",
  });

  const save = trpc.roadmap.upsertItem.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
      toast.success(item ? "Elemento actualizado" : "Elemento creado");
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });

  const remove = trpc.roadmap.deleteItem.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
      toast.success("Elemento eliminado");
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });

  const submit = () => {
    if (form.title.trim().length < 2) {
      toast.error("Ponle un título");
      return;
    }
    save.mutate({
      id: item?.id,
      type: (item?.type as ItemType | undefined) ?? type,
      parentId: item?.parentId ?? parent?.id ?? null,
      title: form.title.trim(),
      summary: form.summary.trim() || null,
      detail: form.detail.trim() || null,
      status: form.status as (typeof STATUS_OPTIONS)[number],
      priority: (form.priority || null) as "P0" | "P1" | "P2" | "P3" | null,
      owner: form.owner.trim() || null,
      startDate: toIso(form.startDate),
      dueDate: toIso(form.dueDate),
      isPublic: form.isPublic,
      sortOrder: Number(form.sortOrder) || 0,
      tags: form.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean)
        .slice(0, 20),
      metadata: (item?.metadata as Record<string, unknown> | undefined) ?? {},
    });
  };

  const input =
    "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/25 focus:border-pink-500/60";

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/75 px-4 py-8 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#101017] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">
              {item ? "Editar" : "Nuevo"} {type === "workstream" ? "frente" : type === "milestone" ? "hito" : "tarea"}
            </p>
            <p className="mt-1 text-xs text-white/40">
              {parent ? `Dentro de: ${parent.title}` : "Nivel superior del roadmap"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/60"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Título</span>
            <input
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              className={input}
              placeholder="Ej. Onboarding asistido + CSV"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Estado</span>
              <select
                value={form.status}
                onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
                className={input}
              >
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Prioridad</span>
              <select
                value={form.priority}
                onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}
                className={input}
              >
                {PRIORITY_OPTIONS.map((priority) => (
                  <option key={priority || "none"} value={priority}>
                    {priority || "Sin prioridad"}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Responsable (rol)</span>
              <input
                value={form.owner}
                onChange={(event) => setForm((prev) => ({ ...prev, owner: event.target.value }))}
                className={input}
                placeholder="Producto, Growth, Founder…"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Orden</span>
              <input
                value={form.sortOrder}
                onChange={(event) => setForm((prev) => ({ ...prev, sortOrder: event.target.value.replace(/[^\d-]/g, "") }))}
                className={input}
                inputMode="numeric"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Inicio</span>
              <input
                type="date"
                value={form.startDate}
                onChange={(event) => setForm((prev) => ({ ...prev, startDate: event.target.value }))}
                className={input}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Fecha objetivo</span>
              <input
                type="date"
                value={form.dueDate}
                onChange={(event) => setForm((prev) => ({ ...prev, dueDate: event.target.value }))}
                className={input}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Resumen</span>
            <textarea
              value={form.summary}
              onChange={(event) => setForm((prev) => ({ ...prev, summary: event.target.value }))}
              className={`${input} min-h-20`}
              placeholder="Una línea para la landing pública"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Detalle interno</span>
            <textarea
              value={form.detail}
              onChange={(event) => setForm((prev) => ({ ...prev, detail: event.target.value }))}
              className={`${input} min-h-32`}
              placeholder="Contexto, dependencias, criterios de aceptación…"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">Tags (coma)</span>
            <input
              value={form.tags}
              onChange={(event) => setForm((prev) => ({ ...prev, tags: event.target.value }))}
              className={input}
              placeholder="onboarding, csv, growth"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <span className="text-xs font-bold text-white/70">Visible en la landing pública</span>
            <input
              type="checkbox"
              checked={form.isPublic}
              onChange={(event) => setForm((prev) => ({ ...prev, isPublic: event.target.checked }))}
              className="h-4 w-4 accent-[#E91E63]"
            />
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          {item ? (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("¿Eliminar este elemento y sus hijos?")) remove.mutate({ id: item.id });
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
              onClick={onClose}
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
              {item ? "Guardar" : "Crear"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

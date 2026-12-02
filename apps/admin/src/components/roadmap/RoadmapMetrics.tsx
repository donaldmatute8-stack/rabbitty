"use client";

import { useState } from "react";
import { LineChart, Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "@rabbitty/ui";
import { trpc } from "@/lib/trpc-client";
import type { RoadmapMetric } from "./types";

export function RoadmapMetrics({ metrics }: { metrics: RoadmapMetric[] }) {
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState<RoadmapMetric | "new" | null>(null);
  const [form, setForm] = useState({
    key: "",
    label: "",
    value: "",
    target: "",
    unit: "",
    period: "2027",
    isPublic: true,
    sortOrder: "0",
  });

  const openNew = () => {
    setForm({
      key: "",
      label: "",
      value: "",
      target: "",
      unit: "",
      period: "2027",
      isPublic: true,
      sortOrder: String(metrics.length * 10),
    });
    setEditing("new");
  };

  const openEdit = (metric: RoadmapMetric) => {
    setForm({
      key: metric.key,
      label: metric.label,
      value: metric.value ?? "",
      target: metric.target ?? "",
      unit: metric.unit ?? "",
      period: metric.period ?? "2027",
      isPublic: metric.isPublic,
      sortOrder: String(metric.sortOrder),
    });
    setEditing(metric);
  };

  const save = trpc.roadmap.upsertMetric.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
      toast.success("Métrica actualizada");
      setEditing(null);
    },
    onError: (error) => toast.error(error.message),
  });

  const remove = trpc.roadmap.deleteMetric.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
      toast.success("Métrica eliminada");
      setEditing(null);
    },
    onError: (error) => toast.error(error.message),
  });

  const submit = () => {
    if (!form.label.trim() || !form.key.trim()) {
      toast.error("Clave y etiqueta son obligatorias");
      return;
    }
    save.mutate({
      id: editing && editing !== "new" ? editing.id : undefined,
      key: form.key.trim(),
      label: form.label.trim(),
      value: form.value.trim() || null,
      target: form.target.trim() || null,
      unit: form.unit.trim() || null,
      period: form.period.trim() || null,
      isPublic: form.isPublic,
      sortOrder: Number(form.sortOrder) || 0,
    });
  };

  const input =
    "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/25 focus:border-pink-500/60";

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white">Métricas del tablero</h2>
          <p className="text-xs text-white/40">Valor actual vs meta. Las públicas salen en la landing.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="flex items-center gap-1.5 rounded-xl bg-[#E91E63] px-3 py-2 text-xs font-black text-white"
        >
          <Plus className="h-3.5 w-3.5" /> Nueva métrica
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map((metric) => (
          <button
            key={metric.id}
            type="button"
            onClick={() => openEdit(metric)}
            className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">{metric.label}</p>
              <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black ${metric.isPublic ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-white/10 bg-white/5 text-white/40"}`}>
                {metric.isPublic ? "Pública" : "Interna"}
              </span>
            </div>
            <p className="mt-2 text-2xl font-black text-white">
              {metric.value ?? "—"}
              {metric.unit ? <span className="ml-1 text-xs text-white/40">{metric.unit}</span> : null}
            </p>
            <p className="mt-1 text-[10px] text-white/35">
              Meta {metric.target ?? "—"} · {metric.period ?? "2027"}
            </p>
          </button>
        ))}
        {metrics.length === 0 && (
          <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-white/35 sm:col-span-2 lg:col-span-3">
            Sin métricas. Crea la primera.
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/75 px-4 py-8 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#101017] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">
                  {editing === "new" ? "Nueva métrica" : "Editar métrica"}
                </p>
                <p className="mt-1 text-xs text-white/40">Valor real, no proyección.</p>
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
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={form.key}
                  onChange={(event) => setForm((prev) => ({ ...prev, key: event.target.value }))}
                  className={input}
                  placeholder="clave (merchant-leads)"
                />
                <input
                  value={form.label}
                  onChange={(event) => setForm((prev) => ({ ...prev, label: event.target.value }))}
                  className={input}
                  placeholder="Etiqueta visible"
                />
                <input
                  value={form.value}
                  onChange={(event) => setForm((prev) => ({ ...prev, value: event.target.value }))}
                  className={input}
                  placeholder="Valor actual"
                />
                <input
                  value={form.target}
                  onChange={(event) => setForm((prev) => ({ ...prev, target: event.target.value }))}
                  className={input}
                  placeholder="Meta"
                />
                <input
                  value={form.unit}
                  onChange={(event) => setForm((prev) => ({ ...prev, unit: event.target.value }))}
                  className={input}
                  placeholder="Unidad"
                />
                <input
                  value={form.period}
                  onChange={(event) => setForm((prev) => ({ ...prev, period: event.target.value }))}
                  className={input}
                  placeholder="Periodo"
                />
                <input
                  value={form.sortOrder}
                  onChange={(event) => setForm((prev) => ({ ...prev, sortOrder: event.target.value.replace(/[^\d-]/g, "") }))}
                  className={input}
                  placeholder="Orden"
                  inputMode="numeric"
                />
                <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                  <span className="text-xs font-bold text-white/70">Pública</span>
                  <input
                    type="checkbox"
                    checked={form.isPublic}
                    onChange={(event) => setForm((prev) => ({ ...prev, isPublic: event.target.checked }))}
                    className="h-4 w-4 accent-[#E91E63]"
                  />
                </label>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-2">
              {editing !== "new" ? (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("¿Eliminar esta métrica?")) remove.mutate({ id: editing.id });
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
                  {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LineChart className="h-3.5 w-3.5" />}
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

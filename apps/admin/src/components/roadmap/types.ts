import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@rabbitty/api";

/**
 * Tipos del tablero privado, inferidos del router. Evita duplicar campos y
 * que la UI se desincronice cuando el roadmap crezca.
 */
type RoadmapTree = inferRouterOutputs<AppRouter>["roadmap"]["tree"];

export type RoadmapItem = RoadmapTree["items"][number];
export type RoadmapNote = RoadmapTree["notes"][number];
export type RoadmapEvent = RoadmapTree["events"][number];
export type RoadmapMetric = RoadmapTree["metrics"][number];

export const STATUS_META: Record<
  string,
  { label: string; dot: string; badge: string }
> = {
  PLANNED: {
    label: "Planeado",
    dot: "bg-white/30",
    badge: "border-white/10 bg-white/5 text-white/60",
  },
  IN_PROGRESS: {
    label: "En curso",
    dot: "bg-pink-400",
    badge: "border-pink-500/35 bg-pink-500/10 text-pink-300",
  },
  BLOCKED: {
    label: "Bloqueado",
    dot: "bg-rose-400",
    badge: "border-rose-500/35 bg-rose-500/10 text-rose-300",
  },
  DONE: {
    label: "Listo",
    dot: "bg-emerald-400",
    badge: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
  },
  PAUSED: {
    label: "Pausado",
    dot: "bg-amber-400",
    badge: "border-amber-500/35 bg-amber-500/10 text-amber-300",
  },
};

export const PRIORITY_META: Record<string, string> = {
  P0: "border-rose-500/35 bg-rose-500/10 text-rose-300",
  P1: "border-amber-500/35 bg-amber-500/10 text-amber-300",
  P2: "border-cyan-500/35 bg-cyan-500/10 text-cyan-300",
  P3: "border-white/10 bg-white/5 text-white/50",
};

export const TYPE_LABEL: Record<string, string> = {
  workstream: "Frente",
  milestone: "Hito",
  task: "Tarea",
};

export function statusMeta(status: string) {
  return STATUS_META[status] ?? STATUS_META.PLANNED;
}

export function fmtDate(value: string | Date | null | undefined): string {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return date.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtDateTime(value: string | Date | null | undefined): string {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return date.toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** `YYYY-MM-DD` para inputs date. */
export function dateInput(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

/** `YYYY-MM-DDTHH:mm` para inputs datetime-local, en hora local. */
export function dateTimeInput(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function toIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

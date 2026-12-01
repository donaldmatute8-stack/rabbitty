"use client";

import type { ReactNode } from "react";
import { cn } from "@rabbitty/ui";
import { AlertTriangle, Loader2, X } from "lucide-react";

/**
 * ── Piezas de UI para el admin móvil (`/m`) ────────────────────────────────
 *
 * Solo se usan dentro de `/m`. No tocan el layout ni las páginas de escritorio.
 * Regla: clases Tailwind estáticas y componentes compactos (sin tablas).
 */

export function MobileCard({
  children,
  className,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const classes = cn(
    "rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-white",
    onClick && "cursor-pointer active:bg-white/[0.08] transition-colors",
    className,
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn(classes, "w-full text-left")}>
        {children}
      </button>
    );
  }
  return <div className={classes}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-end justify-between gap-3">
      <h2 className="text-[11px] font-black uppercase tracking-[0.18em] text-white/45">{children}</h2>
      {action}
    </div>
  );
}

const TONES = {
  default: "border-white/10 bg-white/5 text-white",
  pink: "border-pink-500/30 bg-pink-500/10 text-pink-300",
  green: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  amber: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  red: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  cyan: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
} as const;

export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "default" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: Tone;
  onClick?: () => void;
}) {
  return (
    <MobileCard className={cn("p-3", onClick && "active:scale-[0.99]")} onClick={onClick}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">{label}</p>
      <p
        className={cn(
          "mt-1 text-xl font-black leading-tight",
          tone === "red"
            ? "text-rose-300"
            : tone === "amber"
              ? "text-amber-300"
              : tone === "green"
                ? "text-emerald-300"
                : tone === "pink"
                  ? "text-pink-300"
                  : tone === "cyan"
                    ? "text-cyan-300"
                    : "text-white",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-white/35">{hint}</p>}
    </MobileCard>
  );
}

export function EmptyState({
  title,
  hint,
  icon,
}: {
  title: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 px-6 py-10 text-center">
      {icon ?? <span className="text-2xl">🐰</span>}
      <p className="text-sm font-black text-white">{title}</p>
      {hint && <p className="text-[11px] leading-relaxed text-white/40">{hint}</p>}
    </div>
  );
}

export function LoadingBlock({ label = "Cargando…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/5 bg-white/[0.02] px-4 py-10 text-xs font-bold text-white/50">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-rose-500/25 bg-rose-500/5 px-4 py-5 text-center">
      <AlertTriangle className="mx-auto h-5 w-5 text-rose-400" />
      <p className="mt-2 text-xs font-bold leading-relaxed text-rose-200">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white active:scale-95"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}

export function ModuleUnavailable({ label }: { label: string }) {
  return (
    <EmptyState
      title={`${label} no está habilitado`}
      hint="Tu tipo de negocio no incluye este módulo. Puedes abrir el admin completo desde el inicio."
      icon={<span className="text-2xl">🔒</span>}
    />
  );
}

export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 backdrop-blur-sm">
      <button type="button" aria-label="Cerrar" className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-white/10 bg-[#101017] px-5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] pt-4"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-black text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/60"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/40">{label}</span>
      {children}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/25 focus:border-pink-500/60";

export const primaryButtonClass =
  "flex w-full items-center justify-center gap-2 rounded-2xl bg-[#E91E63] px-4 py-3 text-sm font-black text-white active:scale-[0.99] disabled:opacity-40";

export const secondaryButtonClass =
  "flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-bold text-white/80 active:scale-[0.99] disabled:opacity-40";

export function money(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
}

export function timeShort(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
}

export function dayKey(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function todayKey(): string {
  return dayKey(new Date());
}

export function addDaysKey(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

export function minutesSince(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
}

export function relativeAge(value: string | Date | null | undefined): string {
  const mins = minutesSince(value);
  if (mins === null) return "—";
  if (mins < 1) return "ahora";
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}

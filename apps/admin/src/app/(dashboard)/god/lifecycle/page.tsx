"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Mail,
  PauseCircle,
  PlayCircle,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Send,
  Users,
} from "lucide-react";
import { Card, Button, cn, toast } from "@rabbitty/ui";

interface Step {
  id: string;
  journeyId: string;
  key: string;
  sortOrder: number;
  offsetHours: number;
  category: string;
  title: string;
  message: string;
  route: string | null;
  emailSubject: string | null;
  emailSubjectB: string | null;
  offsetHoursB: number | null;
  abSplit: number;
  transactionalEmail: boolean;
  active: boolean;
}

interface Journey {
  id: string;
  key: string;
  name: string;
  description: string | null;
  audience: string;
  entryEvent: string;
  active: boolean;
}

interface Run {
  id: string;
  userId: string;
  status: string;
  channel: string;
  scheduledAt: string;
  sentAt: string | null;
  reason: string | null;
  dedupeKey: string;
  variant: string;
  openedAt: string | null;
  clickedAt: string | null;
  unsubscribedAt: string | null;
  stepId: string;
  stepTitle: string | null;
  stepCategory: string | null;
  userEmail: string | null;
  userName: string | null;
}

interface RecentNotification {
  id: string;
  title: string;
  type: string;
  route: string | null;
  isRead: boolean;
  createdAt: string;
  userEmail: string | null;
  userName: string | null;
}

interface Delivery {
  id: string;
  channel: string;
  status: string;
  reason: string | null;
  createdAt: string;
  title: string | null;
  userEmail: string | null;
  userName: string | null;
}

interface Overview {
  journeys: Journey[];
  steps: Step[];
  runs: Run[];
  recentNotifications: RecentNotification[];
  deliveries: Delivery[];
  stats: {
    journeys: number;
    activeSteps: number;
    sent24h: number;
    failed7d: number;
    outboxQueued: number;
    outboxFailed: number;
    opened: number;
    clicked: number;
    unsubscribed: number;
    stepStats: Array<{ stepId: string; total: number; opened: number; clicked: number }>;
    abStats: Array<{ variant: string; total: number; opened: number; clicked: number }>;
    users: number;
    emailOptIn: number;
  };
}

async function godQuery<T>(proc: string, input?: unknown): Promise<T> {
  const url = `/api/trpc/${proc}?batch=1&input=${encodeURIComponent(JSON.stringify({ "0": { json: input ?? null } }))}`;
  const r = await fetch(url);
  const data = await r.json();
  if (data?.[0]?.error) throw new Error(data[0].error?.json?.message || data[0].error?.message || "Error");
  return data?.[0]?.result?.data?.json as T;
}

function offsetLabel(hours: number) {
  if (hours === 0) return "Alta";
  if (hours < 24) return `+${hours} h`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest ? `+${days} d ${rest} h` : `+${days} d`;
}

function fmtDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

const CATEGORY: Record<string, string> = {
  ONBOARDING: "bg-sky-500/15 text-sky-300 border-sky-500/25",
  PRODUCT: "bg-violet-500/15 text-violet-300 border-violet-500/25",
  MARKETING: "bg-pink-500/15 text-pink-300 border-pink-500/25",
  RETENTION: "bg-amber-500/15 text-amber-300 border-amber-500/25",
  WINBACK: "bg-rose-500/15 text-rose-300 border-rose-500/25",
};

export default function GodLifecyclePage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    journeyId: "",
    offsetHours: "24",
    category: "PRODUCT",
    title: "",
    message: "",
    route: "",
    emailSubject: "",
    emailSubjectB: "",
    offsetHoursB: "",
    abSplit: "0",
    transactionalEmail: false,
  });

  const load = useCallback(async () => {
    try {
      setData(await godQuery<Overview>("god.lifecycleOverview"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cargar el ciclo de vida");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (data?.journeys.length && !form.journeyId) {
      setForm((f) => ({ ...f, journeyId: data.journeys[0].id }));
    }
  }, [data, form.journeyId]);

  const toggleJourney = async (journey: Journey) => {
    setBusy(journey.id);
    try {
      const r = await fetch("/api/trpc/god.lifecycleToggleJourney?batch=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ "0": { json: { journeyId: journey.id, active: !journey.active } } }),
      });
      const json = await r.json();
      if (json?.[0]?.error) throw new Error(json[0].error?.json?.message || "No se pudo actualizar");
      toast.success(journey.active ? "Journey pausado" : "Journey activado");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(null);
    }
  };

  const toggleStep = async (step: Step) => {
    setBusy(step.id);
    try {
      const r = await fetch("/api/trpc/god.lifecycleToggleStep?batch=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ "0": { json: { stepId: step.id, active: !step.active } } }),
      });
      const json = await r.json();
      if (json?.[0]?.error) throw new Error(json[0].error?.json?.message || "No se pudo actualizar");
      toast.success(step.active ? "Paso pausado" : "Paso activado");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(null);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setForm((f) => ({
      ...f,
      title: "",
      message: "",
      route: "",
      emailSubject: "",
      emailSubjectB: "",
      offsetHoursB: "",
      abSplit: "0",
      transactionalEmail: false,
    }));
  };

  const addStep = async () => {
    if (!form.journeyId || form.title.trim().length < 3 || form.message.trim().length < 10) {
      toast.error("Completa journey, título y mensaje.");
      return;
    }
    setSaving(true);
    try {
      const proc = editingId ? "god.lifecycleUpdateStep" : "god.lifecycleCreateStep";
      const jsonBody = editingId
        ? {
            stepId: editingId,
            offsetHours: Math.max(0, Number(form.offsetHours) || 0),
            category: form.category,
            title: form.title.trim(),
            message: form.message.trim(),
            route: form.route.trim() || undefined,
            emailSubject: form.emailSubject.trim() || undefined,
            emailSubjectB: form.emailSubjectB.trim() || undefined,
            offsetHoursB: form.offsetHoursB ? Math.max(0, Number(form.offsetHoursB) || 0) : null,
            abSplit: Math.max(0, Math.min(100, Number(form.abSplit) || 0)),
            transactionalEmail: form.transactionalEmail,
          }
        : {
            journeyId: form.journeyId,
            offsetHours: Math.max(0, Number(form.offsetHours) || 0),
            category: form.category,
            title: form.title.trim(),
            message: form.message.trim(),
            route: form.route.trim() || undefined,
          };
      const r = await fetch(`/api/trpc/${proc}?batch=1`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ "0": { json: jsonBody } }),
      });
      const json = await r.json();
      if (json?.[0]?.error) throw new Error(json[0].error?.json?.message || "No se pudo guardar");
      toast.success(editingId ? "Paso actualizado" : "Paso agregado");
      resetForm();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (step: Step) => {
    setEditingId(step.id);
    setForm({
      journeyId: step.journeyId,
      offsetHours: String(step.offsetHours),
      category: step.category,
      title: step.title,
      message: step.message,
      route: step.route || "",
      emailSubject: step.emailSubject || "",
      emailSubjectB: step.emailSubjectB || "",
      offsetHoursB: step.offsetHoursB != null ? String(step.offsetHoursB) : "",
      abSplit: String(step.abSplit || 0),
      transactionalEmail: Boolean(step.transactionalEmail),
    });
  };

  const deleteStep = async (step: Step) => {
    if (!window.confirm(`¿Eliminar el paso "${step.title}"? Los envíos ya registrados se conservan.`)) return;
    setBusy(step.id);
    try {
      const r = await fetch("/api/trpc/god.lifecycleDeleteStep?batch=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ "0": { json: { stepId: step.id } } }),
      });
      const json = await r.json();
      if (json?.[0]?.error) throw new Error(json[0].error?.json?.message || "No se pudo eliminar");
      toast.success("Paso eliminado");
      if (editingId === step.id) resetForm();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-gray-400">Cargando ciclo de vida…</div>;
  }
  if (!data) {
    return <div className="p-8 text-sm text-rose-300">No se pudo cargar.</div>;
  }

  const alerts: string[] = [];
  if (data.stats.outboxFailed > 0) alerts.push(`${data.stats.outboxFailed} envíos fallidos en el outbox de ciclo de vida.`);
  if (data.stats.failed7d > 0) alerts.push(`${data.stats.failed7d} pasos fallidos en los últimos 7 días.`);
  if (data.stats.emailOptIn === 0) alerts.push("Nadie tiene activado el correo todavía: los pasos solo saldrán in-app/push.");
  if (data.stats.outboxQueued > 20) alerts.push(`Hay ${data.stats.outboxQueued} avisos en cola; revisa el worker de notificaciones.`);

  return (
    <div className="space-y-5 p-5 md:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="m-0 text-[10px] font-black uppercase tracking-[0.25em] text-pink-400">God · Ecosistema</p>
          <h1 className="m-0 mt-1 text-2xl font-black text-white">Ciclo de vida & notificaciones</h1>
          <p className="m-0 mt-1 text-xs text-gray-400">
            Viajes por etapa: onboarding, producto, marketing, retención y winback. In-app + push + email (opt-in).
          </p>
        </div>
        <Button onClick={() => void load()} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs font-black text-white">
          <RefreshCw className="mr-1 h-3.5 w-3.5" /> Actualizar
        </Button>
      </div>

      {alerts.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-amber-200">
            <AlertTriangle className="h-4 w-4" />
            <p className="m-0 text-xs font-black uppercase tracking-wider">Alertas</p>
          </div>
          <ul className="m-0 mt-2 list-disc space-y-1 pl-5 text-[12px] text-amber-100/80">
            {alerts.map((a) => <li key={a}>{a}</li>)}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-4">
        {[
          { label: "Journeys", value: data.stats.journeys, icon: Activity },
          { label: "Pasos activos", value: data.stats.activeSteps, icon: Send },
          { label: "Enviados 24 h", value: data.stats.sent24h, icon: CheckCircle2 },
          { label: "Fallidos 7 d", value: data.stats.failed7d, icon: AlertTriangle },
          { label: "Usuarios", value: data.stats.users, icon: Users },
          { label: "Email opt-in", value: `${data.stats.emailOptIn}/${data.stats.users}`, icon: Mail },
          { label: "Outbox en cola", value: data.stats.outboxQueued, icon: Clock },
          { label: "Outbox fallido", value: data.stats.outboxFailed, icon: AlertTriangle },
          { label: "Abiertos", value: data.stats.opened, icon: Activity },
          { label: "Clicks", value: data.stats.clicked, icon: Send },
          { label: "Bajas", value: data.stats.unsubscribed, icon: Mail },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between">
                <p className="m-0 text-[10px] font-black uppercase tracking-wider text-gray-500">{card.label}</p>
                <Icon className="h-3.5 w-3.5 text-pink-400" />
              </div>
              <p className="m-0 mt-2 text-xl font-black text-white">{card.value}</p>
            </Card>
          );
        })}
      </div>

      <Card className="border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-violet-300" />
          <p className="m-0 text-sm font-black text-white">A/B de asunto y horario</p>
        </div>
        <p className="m-0 mt-1 text-[11px] text-gray-400">
          El asunto B y el offset B de cada paso se asignan por hash estable de usuario. Aquí ves la respuesta por variante.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[360px] text-left text-[11px]">
            <thead className="text-[9px] uppercase tracking-wider text-gray-500">
              <tr><th className="pb-2">Variante</th><th className="pb-2">Enviados</th><th className="pb-2">Abiertos</th><th className="pb-2">Clicks</th></tr>
            </thead>
            <tbody className="text-gray-300">
              {data.stats.abStats.map((row) => (
                <tr key={row.variant} className="border-t border-white/5">
                  <td className="py-2 font-black text-white">{row.variant}</td>
                  <td className="py-2">{row.total}</td>
                  <td className="py-2">{row.opened}</td>
                  <td className="py-2">{row.clicked}</td>
                </tr>
              ))}
              {data.stats.abStats.length === 0 && (
                <tr><td colSpan={4} className="py-3 text-center text-gray-500">Sin datos A/B todavía.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-emerald-300" />
          <p className="m-0 text-sm font-black text-white">{editingId ? "Editar paso" : "Agregar paso"}</p>
        </div>
        <p className="m-0 mt-1 text-[11px] text-gray-400">
          Se agenda desde la entrada del usuario. Los pasos nuevos también respetan 9–20 h y 1 aviso/20 h.
        </p>
        <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          <select
            value={form.journeyId}
            onChange={(e) => setForm({ ...form, journeyId: e.target.value })}
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
          >
            {data.journeys.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
          <input
            type="number"
            min={0}
            value={form.offsetHours}
            onChange={(e) => setForm({ ...form, offsetHours: e.target.value })}
            placeholder="Horas desde el alta"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
          >
            {Object.keys(CATEGORY).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Título"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white md:col-span-2"
          />
          <input
            value={form.route}
            onChange={(e) => setForm({ ...form, route: e.target.value })}
            placeholder="Ruta interna (ej. /updates)"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
          />
          <textarea
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            placeholder="Mensaje"
            rows={2}
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white md:col-span-2 lg:col-span-2"
          />
          <details className="rounded-xl border border-white/10 bg-black/20 p-3 md:col-span-2 lg:col-span-3">
            <summary className="cursor-pointer text-[11px] font-black text-white/60">
              A/B y email transaccional
            </summary>
            <div className="mt-3 grid gap-2 md:grid-cols-2 lg:grid-cols-3">
              <input
                value={form.emailSubject}
                onChange={(e) => setForm({ ...form, emailSubject: e.target.value })}
                placeholder="Asunto email A (opcional)"
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
              />
              <input
                value={form.emailSubjectB}
                onChange={(e) => setForm({ ...form, emailSubjectB: e.target.value })}
                placeholder="Asunto email B (opcional)"
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={form.abSplit}
                onChange={(e) => setForm({ ...form, abSplit: e.target.value })}
                placeholder="% variante B"
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
              />
              <input
                type="number"
                min={0}
                value={form.offsetHoursB}
                onChange={(e) => setForm({ ...form, offsetHoursB: e.target.value })}
                placeholder="Horas offset B (opcional)"
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
              />
              <label className="flex items-center gap-2 text-[11px] text-white/60">
                <input
                  type="checkbox"
                  checked={form.transactionalEmail}
                  onChange={(e) => setForm({ ...form, transactionalEmail: e.target.checked })}
                  className="accent-pink-500"
                />
                Email transaccional (sale sin opt-in)
              </label>
            </div>
          </details>
          <Button
            onClick={() => void addStep()}
            disabled={saving}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50"
          >
            {saving ? "Guardando…" : editingId ? "Guardar cambios" : "Agregar paso"}
          </Button>
          {editingId && (
            <Button onClick={resetForm} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-black text-white/70">
              Cancelar
            </Button>
          )}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {data.journeys.map((journey) => {
          const steps = data.steps.filter((s) => s.journeyId === journey.id);
          return (
            <Card key={journey.id} className="border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="m-0 text-sm font-black text-white">{journey.name}</p>
                  <p className="m-0 mt-1 text-[11px] text-gray-400">{journey.description}</p>
                  <p className="m-0 mt-2 text-[10px] font-black uppercase tracking-wider text-gray-500">
                    {journey.audience} · entrada {journey.entryEvent} · {journey.active ? "activo" : "pausado"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-black text-gray-400">
                    {steps.length} pasos
                  </span>
                  <button
                    type="button"
                    disabled={busy === journey.id}
                    onClick={() => void toggleJourney(journey)}
                    className={cn(
                      "rounded-lg border px-2 py-1 text-[9px] font-black",
                      journey.active
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
                    )}
                  >
                    {journey.active ? "Pausar journey" : "Activar journey"}
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                {steps.map((step) => (
                  <div key={step.id} className="rounded-xl border border-white/10 bg-black/20 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-black text-gray-400">
                            {offsetLabel(step.offsetHours)}
                          </span>
                          <span className={cn("rounded-full border px-1.5 py-0.5 text-[9px] font-black", CATEGORY[step.category] || CATEGORY.PRODUCT)}>
                            {step.category}
                          </span>
                          {!step.active && <span className="text-[9px] font-black text-rose-300">PAUSADO</span>}
                        </div>
                        <p className="m-0 mt-1.5 text-[12.5px] font-bold text-white">{step.title}</p>
                        <p className="m-0 mt-1 line-clamp-2 text-[11px] text-gray-400">{step.message}</p>
                        {step.route && <p className="m-0 mt-1 text-[10px] text-cyan-300">{step.route}</p>}
                        {(() => {
                          const stats = data.stats.stepStats.find((s) => s.stepId === step.id);
                          return stats ? (
                            <p className="m-0 mt-1 text-[10px] text-gray-500">
                              {stats.total} enviados · {stats.opened} abiertos · {stats.clicked} clicks
                            </p>
                          ) : null;
                        })()}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(step)}
                          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-white/60 hover:bg-white/10"
                          title="Editar paso"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy === step.id}
                          onClick={() => void toggleStep(step)}
                          className={cn(
                            "rounded-lg border p-1.5 transition",
                            step.active
                              ? "border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20",
                          )}
                          title={step.active ? "Pausar paso" : "Activar paso"}
                        >
                          {step.active ? <PauseCircle className="h-3.5 w-3.5" /> : <PlayCircle className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={busy === step.id}
                          onClick={() => void deleteStep(step)}
                          className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                          title="Eliminar paso"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                {steps.length === 0 && <p className="m-0 text-[11px] text-gray-500">Sin pasos.</p>}
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center gap-2">
          <Send className="h-4 w-4 text-pink-400" />
          <p className="m-0 text-sm font-black text-white">Últimos envíos del ciclo</p>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[11px]">
            <thead className="text-[9px] uppercase tracking-wider text-gray-500">
              <tr>
                <th className="pb-2">Usuario</th>
                <th className="pb-2">Paso</th>
                <th className="pb-2">Categoría</th>
                <th className="pb-2">A/B</th>
                <th className="pb-2">Estado</th>
                <th className="pb-2">Abierto</th>
                <th className="pb-2">Click</th>
                <th className="pb-2">Programado</th>
                <th className="pb-2">Enviado</th>
                <th className="pb-2">Canal</th>
              </tr>
            </thead>
            <tbody className="text-gray-300">
              {data.runs.map((run) => (
                <tr key={run.id} className="border-t border-white/5">
                  <td className="py-2">{run.userName || run.userEmail || run.userId.slice(0, 8)}</td>
                  <td className="py-2">{run.stepTitle || run.stepId.slice(0, 12)}</td>
                  <td className="py-2">{run.stepCategory || "—"}</td>
                  <td className="py-2 font-black text-white">{run.variant}</td>
                  <td className={cn("py-2 font-bold", run.status === "FAILED" ? "text-rose-300" : run.status === "SKIPPED" ? "text-amber-300" : "text-emerald-300")}>{run.status}</td>
                  <td className="py-2">{run.openedAt ? "Sí" : "—"}</td>
                  <td className="py-2">{run.clickedAt ? "Sí" : "—"}</td>
                  <td className="py-2">{fmtDate(run.scheduledAt)}</td>
                  <td className="py-2">{fmtDate(run.sentAt)}</td>
                  <td className="py-2 text-gray-500">{run.channel}</td>
                </tr>
              ))}
              {data.runs.length === 0 && (
                <tr><td colSpan={9} className="py-4 text-center text-gray-500">Sin envíos todavía. El worker corre cada 15 min.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-violet-300" />
          <p className="m-0 text-sm font-black text-white">Historial global de notificaciones</p>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-[11px]">
            <thead className="text-[9px] uppercase tracking-wider text-gray-500">
              <tr>
                <th className="pb-2">Usuario</th>
                <th className="pb-2">Título</th>
                <th className="pb-2">Tipo</th>
                <th className="pb-2">Ruta</th>
                <th className="pb-2">Leída</th>
                <th className="pb-2">Fecha</th>
              </tr>
            </thead>
            <tbody className="text-gray-300">
              {data.recentNotifications.map((n) => (
                <tr key={n.id} className="border-t border-white/5">
                  <td className="py-2">{n.userName || n.userEmail || "—"}</td>
                  <td className="py-2">{n.title}</td>
                  <td className="py-2 text-gray-500">{n.type}</td>
                  <td className="py-2 text-cyan-300">{n.route || "—"}</td>
                  <td className="py-2">{n.isRead ? "Sí" : "No"}</td>
                  <td className="py-2">{fmtDate(n.createdAt)}</td>
                </tr>
              ))}
              {data.recentNotifications.length === 0 && (
                <tr><td colSpan={6} className="py-4 text-center text-gray-500">Sin notificaciones todavía.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-emerald-300" />
          <p className="m-0 text-sm font-black text-white">Entregas por canal (push / email)</p>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[11px]">
            <thead className="text-[9px] uppercase tracking-wider text-gray-500">
              <tr>
                <th className="pb-2">Usuario</th>
                <th className="pb-2">Aviso</th>
                <th className="pb-2">Canal</th>
                <th className="pb-2">Estado</th>
                <th className="pb-2">Motivo</th>
                <th className="pb-2">Fecha</th>
              </tr>
            </thead>
            <tbody className="text-gray-300">
              {data.deliveries.map((d) => (
                <tr key={d.id} className="border-t border-white/5">
                  <td className="py-2">{d.userName || d.userEmail || "—"}</td>
                  <td className="py-2">{d.title || "—"}</td>
                  <td className="py-2 text-gray-400">{d.channel}</td>
                  <td className={cn("py-2 font-bold", d.status === "FAILED" ? "text-rose-300" : d.status === "SKIPPED" ? "text-amber-300" : "text-emerald-300")}>{d.status}</td>
                  <td className="py-2 text-gray-500">{d.reason || "—"}</td>
                  <td className="py-2">{fmtDate(d.createdAt)}</td>
                </tr>
              ))}
              {data.deliveries.length === 0 && (
                <tr><td colSpan={6} className="py-4 text-center text-gray-500">Sin entregas registradas.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

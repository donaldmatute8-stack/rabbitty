import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import {
  roadmapItems,
  roadmapMetrics,
  roadmapNotes,
  updatePosts,
} from "@/db/schema";
import { db } from "@/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Roadmap 2027 · Rabbitty",
  description:
    "La ruta de Rabbitty para construir una red comercial local: adquisición, operación, membresías e intercambio.",
  robots: {
    index: false,
    follow: false,
  },
};

type Item = typeof roadmapItems.$inferSelect;
type Metric = typeof roadmapMetrics.$inferSelect;
type Note = typeof roadmapNotes.$inferSelect;
type Update = {
  slug: string;
  title: string;
  summary: string | null;
  publishedAt: Date | null;
};

const STATUS: Record<string, { label: string; className: string }> = {
  PLANNED: { label: "Planeado", className: "border-white/15 bg-white/5 text-white/60" },
  IN_PROGRESS: { label: "En curso", className: "border-pink-500/40 bg-pink-500/10 text-pink-300" },
  BLOCKED: { label: "Bloqueado", className: "border-rose-500/40 bg-rose-500/10 text-rose-300" },
  DONE: { label: "Listo", className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" },
  PAUSED: { label: "Pausado", className: "border-amber-500/40 bg-amber-500/10 text-amber-300" },
};

function statusBadge(status: string) {
  return STATUS[status] ?? STATUS.PLANNED;
}

function shortDate(value: Date | null | undefined): string {
  if (!value) return "";
  return new Date(value).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function monthKey(value: Date | null | undefined): string {
  if (!value) return "sin-fecha";
  const d = new Date(value);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthTitle(value: Date | null | undefined): string {
  if (!value) return "Sin fecha";
  return new Date(value).toLocaleDateString("es-MX", { month: "long", year: "numeric" });
}

function MetricValue({ metric }: { metric: Metric }) {
  if (!metric.value) {
    return <span className="text-white/30">—</span>;
  }
  return (
    <span>
      {metric.value}
      {metric.unit ? <span className="ml-1 text-sm text-white/40">{metric.unit}</span> : null}
    </span>
  );
}

export default async function RoadmapPage() {
  let items: Item[] = [];
  let metrics: Metric[] = [];
  let notes: Note[] = [];
  let updates: Update[] = [];
  let loadError: string | null = null;

  try {
    const [itemRows, metricRows, noteRows, updateRows] = await Promise.all([
      db
        .select()
        .from(roadmapItems)
        .where(eq(roadmapItems.isPublic, true))
        .orderBy(asc(roadmapItems.sortOrder), asc(roadmapItems.dueDate), asc(roadmapItems.createdAt)),
      db
        .select()
        .from(roadmapMetrics)
        .where(eq(roadmapMetrics.isPublic, true))
        .orderBy(asc(roadmapMetrics.sortOrder), asc(roadmapMetrics.label)),
      db
        .select()
        .from(roadmapNotes)
        .where(eq(roadmapNotes.visibility, "PUBLIC"))
        .orderBy(desc(roadmapNotes.createdAt))
        .limit(12),
      db
        .select({
          slug: updatePosts.slug,
          title: updatePosts.title,
          summary: updatePosts.summary,
          publishedAt: updatePosts.publishedAt,
        })
        .from(updatePosts)
        .where(
          and(
            eq(updatePosts.status, "PUBLISHED"),
            inArray(updatePosts.audience, ["GENERAL", "BUSINESS"]),
          ),
        )
        .orderBy(desc(updatePosts.publishedAt))
        .limit(3),
    ]);
    items = itemRows;
    metrics = metricRows;
    notes = noteRows;
    updates = updateRows;
  } catch (error) {
    console.error("[roadmap] no se pudo cargar", error);
    loadError = "No pudimos cargar el roadmap en este momento.";
  }

  const workstreams = items.filter((item) => item.type === "workstream");
  const workstreamIds = new Set(workstreams.map((item) => item.id));
  const milestones = items.filter(
    (item) => item.type === "milestone" && item.parentId && workstreamIds.has(item.parentId),
  );
  const milestoneIds = new Set(milestones.map((item) => item.id));
  const tasks = items.filter(
    (item) => item.type === "task" && item.parentId && milestoneIds.has(item.parentId),
  );

  const milestonesByMonth = new Map<string, Item[]>();
  for (const milestone of milestones) {
    const key = monthKey(milestone.dueDate);
    const list = milestonesByMonth.get(key) ?? [];
    list.push(milestone);
    milestonesByMonth.set(key, list);
  }
  const monthGroups = Array.from(milestonesByMonth.entries()).sort(([a], [b]) => a.localeCompare(b));

  const tasksByMilestone = new Map<string, Item[]>();
  for (const task of tasks) {
    if (!task.parentId) continue;
    const list = tasksByMilestone.get(task.parentId) ?? [];
    list.push(task);
    tasksByMilestone.set(task.parentId, list);
  }

  const lastUpdated = items.reduce<Date | null>((latest, item) => {
    const value = item.updatedAt ?? item.createdAt;
    if (!value) return latest;
    return !latest || value > latest ? value : latest;
  }, null);

  return (
    <div className="min-h-dvh bg-[#06040A] text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -right-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-pink-500/10 blur-[120px]" />
        <div className="absolute -left-40 top-1/3 h-[24rem] w-[24rem] rounded-full bg-violet-500/10 blur-[120px]" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-5">
        <Link href="/" className="flex items-center gap-2 no-underline">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/Ra.png" alt="Rabbitty" className="h-9 w-9 object-contain" />
          <div>
            <p className="text-sm font-black leading-none text-white">Rabbitty</p>
            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-pink-400">
              Roadmap 2027
            </p>
          </div>
        </Link>
        <nav className="flex items-center gap-2 text-xs font-bold">
          <Link href="/updates" className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-white/70 no-underline">
            Novedades
          </Link>
          <a
            href="mailto:hola@rabbitty.me?subject=Rabbitty%202027"
            className="rounded-full bg-[#E91E63] px-3 py-2 text-white no-underline"
          >
            Conversemos
          </a>
        </nav>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-20">
        <section className="pt-8 md:pt-16">
          <p className="inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-pink-300">
            <span className="h-1.5 w-10 rounded-full bg-pink-400" />
            Documento vivo · Bucerías 2027
          </p>
          <h1 className="mt-5 max-w-4xl text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
            Construimos una red comercial local,
            <span className="text-pink-400"> no otra app de delivery.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-sm leading-relaxed text-white/60 md:text-base">
            Rabbitty conecta comercios, Rabbiters y capacidad comercial para que una localidad
            entera pueda crecer junta. Empezamos por Bucerías: densidad antes que cobertura,
            operación antes que promesas y métricas antes que discursos.
          </p>

          <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { value: "50", label: "comercios afiliados" },
              { value: "30", label: "comercios activos" },
              { value: "10", label: "operando en Rabbitty" },
              { value: "1,000", label: "Rabbiters registrados" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <p className="text-2xl font-black text-white md:text-3xl">{stat.value}</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-white/40">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10px] text-white/30">
            Objetivo operativo inicial de Bucerías. No es un pronóstico; es la compuerta para
            replicar el modelo.
          </p>
        </section>

        {loadError && (
          <div className="mt-10 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-200">
            {loadError} Escríbenos a hola@rabbitty.me.
          </div>
        )}

        <section className="mt-16">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">La tesis</p>
          <h2 className="mt-2 text-2xl font-black md:text-3xl">Entrar por donde ya están los comercios</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-3">
            {[
              {
                step: "Nivel 1",
                title: "Presence",
                text: "Perfil, catálogo, horarios, promociones y QR. El comercio existe en Rabbitty sin cambiar su operación.",
              },
              {
                step: "Nivel 2",
                title: "Commerce",
                text: "Pedidos directos, clientes, beneficios y membresías. Rabbitty genera operaciones reales.",
              },
              {
                step: "Nivel 3",
                title: "Operations",
                text: "POS, caja, inventario, reportes y CRM. Rabbitty se vuelve parte de la operación diaria.",
              },
            ].map((level) => (
              <div key={level.title} className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
                <p className="text-[10px] font-black uppercase tracking-wider text-white/35">{level.step}</p>
                <h3 className="mt-1 text-lg font-black text-white">{level.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-white/55">{level.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 max-w-3xl text-xs leading-relaxed text-white/45">
            No pedimos abandonar Uber Eats, DiDi, Rappi ni el POS actual. La propuesta es otro
            canal de clientes, herramientas de fidelización y una plataforma que crece con el
            negocio.
          </p>
        </section>

        <section className="mt-16">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">Los motores</p>
          <h2 className="mt-2 text-2xl font-black md:text-3xl">Cuatro piezas, una red</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {[
              {
                title: "Local Growth Network",
                text: "Adquiere comercios y Rabbiters localidad por localidad. Cinco canales: agregadores, campo, Exchange, referidos y QR en establecimientos.",
              },
              {
                title: "Commerce + Admin",
                text: "Convierte presencia en pedidos y pedidos en hábito: catálogo, clientes, inventario, reportes y operación.",
              },
              {
                title: "Rabbitty Plus",
                text: "Membresía de beneficios, experiencias y ahorro real. Gratis sigue siendo un producto completo.",
              },
              {
                title: "Rabbitty Exchange",
                text: "Convierte inventario comercial no vendido en distribución, alianzas y adquisición. Créditos internos separados de fiat y Bunz.",
              },
            ].map((engine) => (
              <div key={engine.title} className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
                <h3 className="text-base font-black text-white">{engine.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-white/55">{engine.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">La ruta</p>
          <h2 className="mt-2 text-2xl font-black md:text-3xl">2027, mes a mes</h2>
          {monthGroups.length === 0 ? (
            <p className="mt-4 text-sm text-white/40">La ruta detallada se está cargando.</p>
          ) : (
            <div className="mt-5 space-y-3">
              {monthGroups.map(([key, monthMilestones]) => (
                <div key={key} className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black capitalize text-white">
                      {monthTitle(monthMilestones[0]?.dueDate)}
                    </h3>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/30">
                      {monthMilestones.length} hito{monthMilestones.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 md:grid-cols-2">
                    {monthMilestones.map((milestone) => {
                      const badge = statusBadge(milestone.status);
                      const childTasks = tasksByMilestone.get(milestone.id) ?? [];
                      return (
                        <div key={milestone.id} className="rounded-2xl border border-white/10 bg-black/20 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-black leading-snug text-white">{milestone.title}</p>
                            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black ${badge.className}`}>
                              {badge.label}
                            </span>
                          </div>
                          {milestone.summary && (
                            <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">{milestone.summary}</p>
                          )}
                          {childTasks.length > 0 && (
                            <ul className="mt-2 space-y-1">
                              {childTasks.slice(0, 5).map((task) => (
                                <li key={task.id} className="flex items-start gap-2 text-[10px] leading-snug text-white/50">
                                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-pink-400" />
                                  <span>{task.title}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {workstreams.length > 0 && (
          <section className="mt-16">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">Frentes de trabajo</p>
            <h2 className="mt-2 text-2xl font-black md:text-3xl">Lo que se está moviendo</h2>
            <div className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {workstreams.map((workstream) => {
                const wsMilestones = milestones.filter((item) => item.parentId === workstream.id);
                const wsTasks = tasks.filter((task) =>
                  wsMilestones.some((milestone) => milestone.id === task.parentId),
                );
                const done = wsTasks.filter((task) => task.status === "DONE").length;
                const progress = wsTasks.length > 0 ? Math.round((done / wsTasks.length) * 100) : 0;
                return (
                  <div key={workstream.id} className="rounded-3xl border border-white/10 bg-white/[0.04] p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-white">{workstream.title}</h3>
                      <span className="text-[10px] font-bold text-white/35">{progress}%</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-pink-500" style={{ width: `${progress}%` }} />
                    </div>
                    <p className="mt-3 text-[11px] leading-relaxed text-white/45">
                      {workstream.summary ?? "Frente activo del plan 2027."}
                    </p>
                    <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-white/30">
                      {wsMilestones.length} hitos · {wsTasks.length} tareas públicas
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {metrics.length > 0 && (
          <section className="mt-16">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">Tablero</p>
            <h2 className="mt-2 text-2xl font-black md:text-3xl">Cómo medimos el avance</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {metrics.map((metric) => (
                <div key={metric.id} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">{metric.label}</p>
                  <p className="mt-1 text-2xl font-black text-white">
                    <MetricValue metric={metric} />
                  </p>
                  <p className="mt-1 text-[10px] text-white/35">
                    Meta: {metric.target ?? "—"} {metric.unit ?? ""} · {metric.period ?? "2027"}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {(notes.length > 0 || updates.length > 0) && (
          <section className="mt-16 grid gap-6 lg:grid-cols-2">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">Bitácora</p>
              <h2 className="mt-2 text-2xl font-black">Lo último que ajustamos</h2>
              <div className="mt-4 space-y-2">
                {notes.length === 0 && <p className="text-xs text-white/40">Sin notas públicas todavía.</p>}
                {notes.map((note) => (
                  <div key={note.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/30">
                      {shortDate(note.createdAt)}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-white/60">{note.body}</p>
                    {note.updateSlug && (
                      <Link
                        href={`/updates/${note.updateSlug}`}
                        className="mt-2 inline-block text-[10px] font-black text-pink-300 no-underline"
                      >
                        Ver novedad publicada →
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-pink-400">Novedades</p>
              <h2 className="mt-2 text-2xl font-black">Cambios que ya están vivos</h2>
              <div className="mt-4 space-y-2">
                {updates.length === 0 && <p className="text-xs text-white/40">Sin novedades publicadas.</p>}
                {updates.map((update) => (
                  <Link
                    key={update.slug}
                    href={`/updates/${update.slug}`}
                    className="block rounded-2xl border border-white/10 bg-white/[0.03] p-4 no-underline"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/30">
                      {shortDate(update.publishedAt)}
                    </p>
                    <p className="mt-1 text-xs font-black text-white">{update.title}</p>
                    {update.summary && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-white/45">{update.summary}</p>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="mt-16 rounded-[2rem] border border-pink-500/25 bg-gradient-to-br from-pink-500/15 via-violet-500/10 to-transparent p-7 md:p-10">
          <h2 className="text-2xl font-black md:text-3xl">¿Construimos la siguiente localidad juntos?</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/60">
            Buscamos aliados, comercios fundadores, medios y equipos locales que quieran convertir
            capacidad disponible en crecimiento real. Si te interesa el modelo, hablemos.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <a
              href="mailto:hola@rabbitty.me?subject=Rabbitty%202027"
              className="rounded-full bg-[#E91E63] px-5 py-3 text-xs font-black text-white no-underline"
            >
              hola@rabbitty.me
            </a>
            <Link
              href="/updates"
              className="rounded-full border border-white/15 bg-white/5 px-5 py-3 text-xs font-black text-white/80 no-underline"
            >
              Ver novedades
            </Link>
          </div>
        </section>

        <footer className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-5 text-[10px] text-white/30 md:flex-row md:items-center md:justify-between">
          <p>Rabbitty · Roadmap 2027 · Documento vivo, no una promesa cerrada.</p>
          <p>
            Última actualización: {lastUpdated ? shortDate(lastUpdated) : "—"} ·{" "}
            <a href="mailto:hola@rabbitty.me" className="text-white/40">
              hola@rabbitty.me
            </a>
          </p>
        </footer>
      </main>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutList,
  LineChart,
  Loader2,
  Plus,
  StickyNote,
} from "lucide-react";
import { toast } from "@rabbitty/ui";
import { trpc } from "@/lib/trpc-client";
import { RoadmapItemEditor } from "./RoadmapItemEditor";
import { RoadmapAgenda } from "./RoadmapAgenda";
import { RoadmapMetrics } from "./RoadmapMetrics";
import { RoadmapNotes } from "./RoadmapNotes";
import {
  PRIORITY_META,
  STATUS_META,
  fmtDate,
  statusMeta,
  type RoadmapItem,
} from "./types";

type Tab = "board" | "agenda" | "metrics" | "notes";
type ItemType = "workstream" | "milestone" | "task";

type EditorState = {
  type: ItemType;
  item?: RoadmapItem | null;
  parent?: RoadmapItem | null;
};

export function RoadmapAdmin({ email }: { email: string }) {
  const utils = trpc.useUtils();
  const tree = trpc.roadmap.tree.useQuery(undefined, { staleTime: 10_000 });
  const [tab, setTab] = useState<Tab>("board");
  const [editor, setEditor] = useState<EditorState | null>(null);

  const quickStatus = trpc.roadmap.upsertItem.useMutation({
    onSuccess: async () => {
      await utils.roadmap.tree.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  const data = tree.data;
  const items = data?.items ?? [];
  const workstreams = useMemo(
    () =>
      items
        .filter((item) => item.type === "workstream")
        .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title)),
    [items],
  );
  const milestones = useMemo(() => items.filter((item) => item.type === "milestone"), [items]);
  const tasks = useMemo(() => items.filter((item) => item.type === "task"), [items]);

  const stats = useMemo(() => {
    const done = tasks.filter((task) => task.status === "DONE").length;
    const inProgress = tasks.filter((task) => task.status === "IN_PROGRESS").length;
    const blocked = tasks.filter((task) => task.status === "BLOCKED").length;
    return { total: tasks.length, done, inProgress, blocked };
  }, [tasks]);

  const progress = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;

  if (tree.isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-white/50">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando roadmap…
      </div>
    );
  }

  if (tree.error || !data) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-rose-500/25 bg-rose-500/5 p-6 text-center">
        <p className="text-sm font-black text-rose-200">No se pudo cargar el roadmap</p>
        <p className="mt-2 text-xs text-white/50">{tree.error?.message}</p>
        <button
          type="button"
          onClick={() => void tree.refetch()}
          className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-white"
        >
          Reintentar
        </button>
      </div>
    );
  }

  const tabs: Array<{ key: Tab; label: string; icon: typeof LayoutList }> = [
    { key: "board", label: "Roadmap", icon: LayoutList },
    { key: "agenda", label: "Agenda", icon: CalendarDays },
    { key: "metrics", label: "Métricas", icon: LineChart },
    { key: "notes", label: "Bitácora", icon: StickyNote },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <header className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-pink-400">
              Privado · {email}
            </p>
            <h1 className="mt-1 text-2xl font-black text-white md:text-3xl">Roadmap 2027</h1>
            <p className="mt-1 text-xs text-white/45">
              Tablero vivo de Growth Network, Commerce, Exchange, Plus y plataforma. Lo público se
              publica en la landing; lo interno se queda aquí.
            </p>
            <p className="mt-2 text-[10px] text-white/30">
              Última actualización: {data.updatedAt ? fmtDate(data.updatedAt) : "—"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="https://app.rabbitty.me/roadmap"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-white/70 no-underline"
            >
              Ver landing <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setEditor({ type: "workstream" })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E91E63] px-3 py-2 text-xs font-black text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Nuevo frente
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-5">
          {[
            { label: "Tareas", value: stats.total },
            { label: "Listas", value: stats.done },
            { label: "En curso", value: stats.inProgress },
            { label: "Bloqueadas", value: stats.blocked },
            { label: "Avance", value: `${progress}%` },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-white/10 bg-black/20 p-3">
              <p className="text-[9px] font-bold uppercase tracking-wider text-white/35">{stat.label}</p>
              <p className="mt-1 text-xl font-black text-white">{stat.value}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-pink-500" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03] p-1">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
              tab === key ? "bg-pink-500/15 text-pink-300" : "text-white/50 hover:text-white"
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </nav>

      {tab === "board" && (
        <div className="space-y-4">
          {workstreams.length === 0 && (
            <div className="rounded-3xl border border-dashed border-white/10 px-6 py-12 text-center">
              <p className="text-sm font-black text-white">Sin frentes todavía</p>
              <p className="mt-1 text-xs text-white/40">
                Crea el primero para empezar a colgar hitos y tareas.
              </p>
            </div>
          )}

          {workstreams.map((workstream) => {
            const wsMilestones = milestones
              .filter((milestone) => milestone.parentId === workstream.id)
              .sort((a, b) => {
                const aDate = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
                const bDate = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
                return aDate - bDate || a.sortOrder - b.sortOrder;
              });
            const wsTaskIds = new Set(wsMilestones.map((milestone) => milestone.id));
            const wsTasks = tasks.filter((task) => task.parentId && wsTaskIds.has(task.parentId));
            const wsDone = wsTasks.filter((task) => task.status === "DONE").length;
            const wsProgress = wsTasks.length > 0 ? Math.round((wsDone / wsTasks.length) * 100) : 0;

            return (
              <section key={workstream.id} className="rounded-3xl border border-white/10 bg-white/[0.03] p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-black text-white">{workstream.title}</h2>
                      <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black ${statusMeta(workstream.status).badge}`}>
                        {statusMeta(workstream.status).label}
                      </span>
                      {!workstream.isPublic && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-bold text-white/40">
                          <EyeOff className="h-2.5 w-2.5" /> Interno
                        </span>
                      )}
                    </div>
                    {workstream.summary && (
                      <p className="mt-1 max-w-3xl text-xs leading-relaxed text-white/45">{workstream.summary}</p>
                    )}
                    <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-white/30">
                      {wsMilestones.length} hitos · {wsTasks.length} tareas · {wsProgress}% listo
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditor({ type: "workstream", item: workstream })}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10px] font-bold text-white/60"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditor({ type: "milestone", parent: workstream })}
                      className="rounded-lg border border-pink-500/30 bg-pink-500/10 px-2.5 py-1.5 text-[10px] font-black text-pink-300"
                    >
                      + Hito
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  {wsMilestones.map((milestone) => {
                    const msTasks = tasks
                      .filter((task) => task.parentId === milestone.id)
                      .sort((a, b) => a.sortOrder - b.sortOrder);
                    const done = msTasks.filter((task) => task.status === "DONE").length;
                    const meta = statusMeta(milestone.status);
                    return (
                      <div key={milestone.id} className="rounded-2xl border border-white/10 bg-black/20 p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <ChevronRight className="h-3.5 w-3.5 text-white/25" />
                              <p className="text-sm font-black text-white">{milestone.title}</p>
                              <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black ${meta.badge}`}>
                                {meta.label}
                              </span>
                              <span className="text-[10px] text-white/35">{fmtDate(milestone.dueDate)}</span>
                              {!milestone.isPublic && <EyeOff className="h-3 w-3 text-white/25" />}
                            </div>
                            {milestone.summary && (
                              <p className="mt-1 text-[11px] leading-relaxed text-white/40">{milestone.summary}</p>
                            )}
                            <p className="mt-1 text-[10px] text-white/25">
                              {done}/{msTasks.length} tareas listas
                            </p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditor({ type: "milestone", item: milestone, parent: workstream })}
                              className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-bold text-white/60"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditor({ type: "task", parent: milestone })}
                              className="rounded-lg border border-pink-500/30 bg-pink-500/10 px-2 py-1 text-[10px] font-black text-pink-300"
                            >
                              + Tarea
                            </button>
                          </div>
                        </div>

                        {msTasks.length > 0 && (
                          <div className="mt-2 divide-y divide-white/5">
                            {msTasks.map((task) => {
                              const taskMeta = statusMeta(task.status);
                              return (
                                <div
                                  key={task.id}
                                  className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setEditor({ type: "task", item: task, parent: milestone })}
                                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                  >
                                    <span className={`h-2 w-2 shrink-0 rounded-full ${taskMeta.dot}`} />
                                    <span className="min-w-0">
                                      <span className="block truncate text-xs font-bold text-white/85">
                                        {task.title}
                                      </span>
                                      <span className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-white/35">
                                        {task.owner && <span>{task.owner}</span>}
                                        {task.dueDate && <span>{fmtDate(task.dueDate)}</span>}
                                        {task.priority && (
                                          <span className={`rounded-full border px-1.5 py-0.5 text-[8px] font-black ${PRIORITY_META[task.priority] ?? PRIORITY_META.P3}`}>
                                            {task.priority}
                                          </span>
                                        )}
                                        {task.isPublic ? (
                                          <Eye className="h-3 w-3" />
                                        ) : (
                                          <EyeOff className="h-3 w-3" />
                                        )}
                                      </span>
                                    </span>
                                  </button>
                                  <select
                                    value={task.status}
                                    onChange={(event) =>
                                      quickStatus.mutate({
                                        id: task.id,
                                        type: "task",
                                        title: task.title,
                                        status: event.target.value as
                                          | "PLANNED"
                                          | "IN_PROGRESS"
                                          | "BLOCKED"
                                          | "DONE"
                                          | "PAUSED",
                                      })
                                    }
                                    disabled={quickStatus.isPending}
                                    className="w-full shrink-0 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-[10px] font-bold text-white/70 sm:w-32"
                                  >
                                    {Object.entries(STATUS_META).map(([key, value]) => (
                                      <option key={key} value={key}>
                                        {value.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {wsMilestones.length === 0 && (
                    <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-white/30">
                      Sin hitos. Agrega el primero.
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {tab === "agenda" && <RoadmapAgenda events={data.events} />}
      {tab === "metrics" && <RoadmapMetrics metrics={data.metrics} />}
      {tab === "notes" && <RoadmapNotes notes={data.notes} items={items} />}

      {editor && (
        <RoadmapItemEditor
          key={`${editor.item?.id ?? "new"}-${editor.parent?.id ?? "root"}-${editor.type}`}
          item={editor.item}
          type={editor.type}
          parent={editor.parent}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}

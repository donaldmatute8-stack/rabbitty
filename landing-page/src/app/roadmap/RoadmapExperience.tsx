"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  AnimatePresence,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Coins,
  Compass,
  ExternalLink,
  Layers3,
  LineChart,
  Lock,
  Mail,
  Network,
  Radio,
  Sparkles,
  Target,
  Users,
  Zap,
} from "lucide-react";
import type { PublicRoadmapItem, RoadmapData } from "@/lib/roadmap";

/**
 * ── RoadmapExperience ── landing web3 del Roadmap 2027 ─────────────────────
 *
 * Client component: animaciones, red interactiva, timeline filtrable y
 * contadores. Los datos vienen del servidor (solo `isPublic = true`).
 */

const APP_URL = "https://app.rabbitty.me";
const CONTACT = "hola@rabbitty.me";

const STATUS: Record<string, { label: string; className: string; dot: string }> = {
  PLANNED: {
    label: "Planeado",
    className: "border-white/10 bg-white/5 text-white/60",
    dot: "bg-white/40",
  },
  IN_PROGRESS: {
    label: "En curso",
    className: "border-pink-500/40 bg-pink-500/10 text-pink-300",
    dot: "bg-pink-400",
  },
  BLOCKED: {
    label: "Bloqueado",
    className: "border-rose-500/40 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
  },
  DONE: {
    label: "Listo",
    className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  PAUSED: {
    label: "Pausado",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
};

function statusMeta(status: string) {
  return STATUS[status] ?? STATUS.PLANNED;
}

function monthLabel(value: string | null): string {
  if (!value) return "Sin fecha";
  return new Date(value).toLocaleDateString("es-MX", { month: "long", year: "numeric" });
}

function monthShort(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("es-MX", { month: "short", year: "2-digit" });
}

function quarterOf(value: string | null): string {
  if (!value) return "sin-fecha";
  const date = new Date(value);
  const year = date.getFullYear();
  if (year <= 2026) return "dic26";
  return `q${Math.floor(date.getMonth() / 3) + 1}`;
}

function numeric(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = String(value).replace(/,/g, "").match(/\d+(\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function Counter({
  to,
  suffix = "",
  prefix = "",
  decimals = 0,
}: {
  to: number;
  suffix?: string;
  prefix?: string;
  decimals?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const reduced = useReducedMotion();
  const [value, setValue] = useState(() => (reduced ? to : 0));

  useEffect(() => {
    if (!inView || reduced) return;
    let frame = 0;
    const start = performance.now();
    const duration = 1200;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(to * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inView, reduced, to]);

  return (
    <span ref={ref}>
      {prefix}
      {value.toLocaleString("es-MX", {
        maximumFractionDigits: decimals,
        minimumFractionDigits: decimals,
      })}
      {suffix}
    </span>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <Reveal className="max-w-3xl">
      <p className="flex items-center gap-2 font-mono text-[10px] font-black uppercase tracking-[0.28em] text-pink-400">
        <span className="h-px w-8 bg-pink-500/60" />
        {eyebrow}
      </p>
      <h2 className="mt-3 text-3xl font-black leading-[1.08] tracking-tight md:text-5xl">{title}</h2>
      {description && (
        <p className="mt-4 text-sm leading-relaxed text-white/55 md:text-base">{description}</p>
      )}
    </Reveal>
  );
}

function Starfield() {
  const stars = useMemo(
    () =>
      Array.from({ length: 46 }, (_, index) => ({
        left: (index * 37 + 11) % 100,
        top: (index * 53 + 7) % 100,
        size: index % 7 === 0 ? 2 : 1,
        delay: (index % 9) * 0.6,
        opacity: 0.25 + ((index * 13) % 50) / 100,
      })),
    [],
  );
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#050208]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(233,30,99,0.16),transparent_42%),radial-gradient(circle_at_82%_18%,rgba(124,58,237,0.16),transparent_44%),radial-gradient(circle_at_50%_96%,rgba(6,182,212,0.08),transparent_45%)]" />
      <div
        className="absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.07) 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          maskImage: "radial-gradient(circle at 50% 30%, black 10%, transparent 78%)",
          WebkitMaskImage: "radial-gradient(circle at 50% 30%, black 10%, transparent 78%)",
        }}
      />
      {stars.map((star, index) => (
        <motion.span
          key={index}
          className="absolute rounded-full bg-white"
          style={{
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: star.size,
            height: star.size,
            opacity: star.opacity,
          }}
          animate={{ opacity: [star.opacity * 0.35, star.opacity, star.opacity * 0.35] }}
          transition={{ duration: 4 + (index % 5), repeat: Infinity, delay: star.delay }}
        />
      ))}
      <motion.div
        className="absolute -left-40 top-1/4 h-[34rem] w-[34rem] rounded-full bg-pink-500/10 blur-[130px]"
        animate={{ x: [0, 50, 0], y: [0, -30, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute -right-40 top-1/2 h-[30rem] w-[30rem] rounded-full bg-violet-500/10 blur-[130px]"
        animate={{ x: [0, -40, 0], y: [0, 40, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}

function EngineNetwork({
  workstreams,
  milestones,
  tasks,
}: {
  workstreams: PublicRoadmapItem[];
  milestones: PublicRoadmapItem[];
  tasks: PublicRoadmapItem[];
}) {
  const [selectedId, setSelectedId] = useState(workstreams[0]?.id ?? "");
  const selected = workstreams.find((item) => item.id === selectedId) ?? workstreams[0] ?? null;
  const nodes = workstreams.slice(0, 6).map((workstream, index, list) => {
    const angle = (index / Math.max(list.length, 1)) * Math.PI * 2 - Math.PI / 2;
    return {
      workstream,
      x: 200 + Math.cos(angle) * 124,
      y: 200 + Math.sin(angle) * 124,
    };
  });

  const selectedMilestones = selected
    ? milestones.filter((milestone) => milestone.parentId === selected.id)
    : [];
  const selectedMilestoneIds = new Set(selectedMilestones.map((milestone) => milestone.id));
  const selectedTasks = tasks.filter(
    (task) => task.parentId && selectedMilestoneIds.has(task.parentId),
  );
  const done = selectedTasks.filter((task) => task.status === "DONE").length;
  const progress = selectedTasks.length ? Math.round((done / selectedTasks.length) * 100) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
      <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-black/30 p-3 backdrop-blur-xl">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(233,30,99,0.12),transparent_62%)]" />
        <svg viewBox="0 0 400 400" className="relative z-10 h-auto w-full" role="img" aria-label="Red de motores del roadmap">
          <defs>
            <filter id="node-glow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="core-fill" cx="50%" cy="40%" r="70%">
              <stop offset="0%" stopColor="#FF6B9E" />
              <stop offset="55%" stopColor="#E91E63" />
              <stop offset="100%" stopColor="#7C3AED" />
            </radialGradient>
          </defs>

          {nodes.map(({ workstream, x, y }) => (
            <g key={`line-${workstream.id}`}>
              <line
                x1="200"
                y1="200"
                x2={x}
                y2={y}
                stroke={selected?.id === workstream.id ? "rgba(233,30,99,0.75)" : "rgba(255,255,255,0.12)"}
                strokeWidth={selected?.id === workstream.id ? 1.6 : 1}
                strokeDasharray="4 6"
              />
              <motion.circle
                r="2.4"
                fill={selected?.id === workstream.id ? "#FF6B9E" : "rgba(255,255,255,0.45)"}
                animate={{ cx: [200, x], cy: [200, y], opacity: [0, 1, 0] }}
                transition={{
                  duration: 3.2,
                  repeat: Infinity,
                  delay: (workstream.sortOrder % 10) / 4,
                  ease: "easeInOut",
                }}
              />
            </g>
          ))}

          <motion.circle
            cx="200"
            cy="200"
            r="48"
            fill="url(#core-fill)"
            filter="url(#node-glow)"
            animate={{ r: [46, 50, 46] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          />
          <text x="200" y="196" textAnchor="middle" className="fill-white text-[13px] font-black">
            RABBITTY
          </text>
          <text x="200" y="211" textAnchor="middle" className="fill-white/70 text-[8px] font-bold tracking-[0.22em]">
            2027
          </text>

          {nodes.map(({ workstream, x, y }) => {
            const active = selected?.id === workstream.id;
            return (
              <g
                key={workstream.id}
                onClick={() => setSelectedId(workstream.id)}
                onMouseEnter={() => setSelectedId(workstream.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") setSelectedId(workstream.id);
                }}
                className="cursor-pointer outline-none"
              >
                <motion.circle
                  cx={x}
                  cy={y}
                  r={active ? 17 : 12}
                  fill={active ? "rgba(233,30,99,0.22)" : "rgba(255,255,255,0.06)"}
                  stroke={active ? "#FF6B9E" : "rgba(255,255,255,0.25)"}
                  strokeWidth={active ? 1.6 : 1}
                  animate={active ? { r: [16, 19, 16] } : { r: 12 }}
                  transition={{ duration: 2.4, repeat: active ? Infinity : 0 }}
                />
                <circle cx={x} cy={y} r="3" fill={active ? "#FF6B9E" : "rgba(255,255,255,0.65)"} />
                <text
                  x={x}
                  y={y + (y < 200 ? -24 : 28)}
                  textAnchor="middle"
                  className={active ? "fill-white text-[8px] font-black" : "fill-white/55 text-[8px] font-bold"}
                >
                  {workstream.title.length > 22 ? `${workstream.title.slice(0, 20)}…` : workstream.title}
                </text>
              </g>
            );
          })}
        </svg>
        <p className="relative z-10 mt-1 text-center font-mono text-[9px] uppercase tracking-[0.22em] text-white/25">
          Toca un nodo para explorar
        </p>
      </div>

      <AnimatePresence mode="wait">
        {selected && (
          <motion.div
            key={selected.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35 }}
            className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[9px] font-black uppercase tracking-[0.24em] text-pink-400">
                Motor activo
              </p>
              <span className={`rounded-full border px-2.5 py-0.5 text-[9px] font-black ${statusMeta(selected.status).className}`}>
                {statusMeta(selected.status).label}
              </span>
            </div>
            <h3 className="mt-2 text-2xl font-black">{selected.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-white/55">
              {selected.summary ?? "Frente activo del plan 2027."}
            </p>
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                <p className="font-mono text-[8px] uppercase tracking-wider text-white/35">Hitos</p>
                <p className="mt-1 text-lg font-black">{selectedMilestones.length}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                <p className="font-mono text-[8px] uppercase tracking-wider text-white/35">Tareas</p>
                <p className="mt-1 text-lg font-black">{selectedTasks.length}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 p-3">
                <p className="font-mono text-[8px] uppercase tracking-wider text-white/35">Avance</p>
                <p className="mt-1 text-lg font-black text-pink-300">{progress}%</p>
              </div>
            </div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-pink-500 to-violet-500"
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.8 }}
              />
            </div>
            {selected.owner && (
              <p className="mt-4 font-mono text-[9px] uppercase tracking-wider text-white/30">
                Responsable: {selected.owner}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Timeline({
  milestones,
  tasks,
}: {
  milestones: PublicRoadmapItem[];
  tasks: PublicRoadmapItem[];
}) {
  const [filter, setFilter] = useState("todo");
  const [expanded, setExpanded] = useState<string | null>(milestones[0]?.id ?? null);

  const tasksByMilestone = useMemo(() => {
    const map = new Map<string, PublicRoadmapItem[]>();
    for (const task of tasks) {
      if (!task.parentId) continue;
      const list = map.get(task.parentId) ?? [];
      list.push(task);
      map.set(task.parentId, list);
    }
    return map;
  }, [tasks]);

  const filtered = milestones
    .filter((milestone) => (filter === "todo" ? true : quarterOf(milestone.dueDate) === filter))
    .sort((a, b) => {
      const aTime = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

  const filters = [
    { key: "todo", label: "Todo 2027" },
    { key: "dic26", label: "Dic 26" },
    { key: "q1", label: "Q1" },
    { key: "q2", label: "Q2" },
    { key: "q3", label: "Q3" },
    { key: "q4", label: "Q4" },
  ];

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {filters.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={`rounded-full border px-3.5 py-1.5 font-mono text-[10px] font-black uppercase tracking-wider transition-colors ${
              filter === item.key
                ? "border-pink-500/50 bg-pink-500/15 text-pink-300"
                : "border-white/10 bg-white/[0.03] text-white/45 hover:text-white/70"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="relative mt-6">
        <div className="absolute bottom-0 left-[15px] top-0 w-px bg-gradient-to-b from-pink-500/60 via-white/10 to-transparent md:left-1/2" />
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {filtered.map((milestone, index) => {
              const meta = statusMeta(milestone.status);
              const childTasks = tasksByMilestone.get(milestone.id) ?? [];
              const isOpen = expanded === milestone.id;
              return (
                <motion.div
                  key={milestone.id}
                  layout
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.35, delay: Math.min(index * 0.03, 0.25) }}
                  className={`relative pl-10 md:w-[calc(50%-24px)] md:pl-0 ${
                    index % 2 === 0 ? "md:mr-auto md:pr-8 md:text-right" : "md:ml-auto md:pl-8"
                  }`}
                >
                  <span
                    className={`absolute left-[9px] top-6 h-3.5 w-3.5 rounded-full border-2 border-[#050208] ${meta.dot} md:left-auto ${
                      index % 2 === 0 ? "md:-right-[31px]" : "md:-left-[31px]"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : milestone.id)}
                    className="w-full rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left backdrop-blur-md transition-colors hover:border-pink-500/25 hover:bg-white/[0.06] md:text-inherit"
                  >
                    <div className={`flex items-center gap-2 ${index % 2 === 0 ? "md:justify-end" : ""}`}>
                      <span className="font-mono text-[9px] font-black uppercase tracking-[0.2em] text-pink-400">
                        {monthShort(milestone.dueDate)}
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[8px] font-black ${meta.className}`}>
                        {meta.label}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-black text-white">{milestone.title}</p>
                    {milestone.summary && (
                      <p className="mt-1 text-[11px] leading-relaxed text-white/45">{milestone.summary}</p>
                    )}
                    <p className="mt-2 font-mono text-[9px] uppercase tracking-wider text-white/25">
                      {childTasks.length} tareas · {monthLabel(milestone.dueDate)}
                    </p>
                    <AnimatePresence>
                      {isOpen && childTasks.length > 0 && (
                        <motion.ul
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="mt-2 space-y-1 overflow-hidden text-left"
                        >
                          {childTasks.slice(0, 6).map((task) => (
                            <li
                              key={task.id}
                              className="flex items-start gap-2 text-[10px] leading-snug text-white/45"
                            >
                              <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${statusMeta(task.status).dot}`} />
                              <span>{task.title}</span>
                            </li>
                          ))}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
        {filtered.length === 0 && (
          <p className="mt-6 rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center text-xs text-white/35">
            Sin hitos públicos en este filtro.
          </p>
        )}
      </div>
    </div>
  );
}

function WorkstreamCards({
  workstreams,
  milestones,
  tasks,
}: {
  workstreams: PublicRoadmapItem[];
  milestones: PublicRoadmapItem[];
  tasks: PublicRoadmapItem[];
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {workstreams.map((workstream, index) => {
        const wsMilestones = milestones.filter((milestone) => milestone.parentId === workstream.id);
        const ids = new Set(wsMilestones.map((milestone) => milestone.id));
        const wsTasks = tasks.filter((task) => task.parentId && ids.has(task.parentId));
        const done = wsTasks.filter((task) => task.status === "DONE").length;
        const progress = wsTasks.length ? Math.round((done / wsTasks.length) * 100) : 0;
        const circumference = 2 * Math.PI * 26;
        return (
          <Reveal key={workstream.id} delay={index * 0.05}>
            <div className="group relative h-full overflow-hidden rounded-3xl border border-white/10 bg-white/[0.035] p-5 backdrop-blur-md transition-colors hover:border-pink-500/25">
              <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-pink-500/10 blur-2xl transition-opacity group-hover:opacity-100" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[8px] font-black uppercase tracking-[0.2em] text-pink-400">
                    Frente {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="mt-1 text-base font-black text-white">{workstream.title}</h3>
                </div>
                <div className="relative h-16 w-16 shrink-0">
                  <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
                    <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
                    <motion.circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="url(#ring-gradient)"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      initial={{ strokeDashoffset: circumference }}
                      whileInView={{ strokeDashoffset: circumference * (1 - progress / 100) }}
                      viewport={{ once: true }}
                      transition={{ duration: 1, delay: 0.2 }}
                    />
                    <defs>
                      <linearGradient id="ring-gradient" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#E91E63" />
                        <stop offset="100%" stopColor="#7C3AED" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-white">
                    {progress}%
                  </span>
                </div>
              </div>
              <p className="mt-2 line-clamp-3 text-[11px] leading-relaxed text-white/45">
                {workstream.summary ?? "Frente activo del plan 2027."}
              </p>
              <div className="mt-3 flex items-center gap-3 font-mono text-[9px] uppercase tracking-wider text-white/30">
                <span>{wsMilestones.length} hitos</span>
                <span>{wsTasks.length} tareas</span>
                <span className="ml-auto text-pink-300/80">{statusMeta(workstream.status).label}</span>
              </div>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}

function MetricsGrid({ metrics }: { metrics: RoadmapData["metrics"] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {metrics.map((metric, index) => {
        const value = numeric(metric.value);
        const target = numeric(metric.target);
        const progress = value != null && target && target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
        return (
          <Reveal key={metric.key} delay={index * 0.04}>
            <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-5 backdrop-blur-md">
              <p className="font-mono text-[8px] font-black uppercase tracking-[0.2em] text-white/35">
                {metric.period ?? "2027"}
              </p>
              <p className="mt-2 text-3xl font-black text-white">
                {metric.value ?? "—"}
                {metric.unit && <span className="ml-1 text-xs font-bold text-white/35">{metric.unit}</span>}
              </p>
              <p className="mt-1 text-[10px] text-white/35">
                {metric.label} · meta {metric.target ?? "—"}
              </p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-pink-500 to-violet-500"
                  initial={{ width: 0 }}
                  whileInView={{ width: `${Math.max(progress, value && value > 0 ? 4 : 0)}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.9, delay: 0.15 }}
                />
              </div>
            </div>
          </Reveal>
        );
      })}
    </div>
  );
}

export function RoadmapExperience({ data }: { data: RoadmapData }) {
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 90, damping: 25, restDelta: 0.001 });
  const [mobileSection, setMobileSection] = useState("");

  const workstreams = data.items.filter((item) => item.type === "workstream");
  const workstreamIds = new Set(workstreams.map((item) => item.id));
  const milestones = data.items.filter(
    (item) => item.type === "milestone" && item.parentId && workstreamIds.has(item.parentId),
  );
  const milestoneIds = new Set(milestones.map((item) => item.id));
  const tasks = data.items.filter(
    (item) => item.type === "task" && item.parentId && milestoneIds.has(item.parentId),
  );

  const totalTasks = tasks.length;
  const doneTasks = tasks.filter((task) => task.status === "DONE").length;
  const inProgress = tasks.filter((task) => task.status === "IN_PROGRESS").length;
  const globalProgress = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#050208] text-white">
      <Starfield />

      <motion.div
        className="fixed inset-x-0 top-0 z-[80] h-[2px] origin-left bg-gradient-to-r from-pink-500 via-violet-500 to-cyan-400"
        style={{ scaleX: progress }}
      />

      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#050208]/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5 no-underline">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/Ra.png" alt="Rabbitty" className="h-8 w-8 object-contain" />
            <div>
              <p className="text-xs font-black leading-none text-white">Rabbitty</p>
              <p className="mt-0.5 font-mono text-[8px] font-black uppercase tracking-[0.24em] text-pink-400">
                Growth Network
              </p>
            </div>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {[
              ["Tesis", "tesis"],
              ["Motores", "motores"],
              ["Ruta", "ruta"],
              ["Métricas", "metricas"],
              ["Bitácora", "bitacora"],
            ].map(([label, id]) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollTo(id)}
                className="rounded-full px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider text-white/45 transition-colors hover:text-white"
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/updates"
              className="hidden rounded-full border border-white/10 bg-white/5 px-3 py-2 font-mono text-[9px] font-black uppercase tracking-wider text-white/70 no-underline sm:inline-flex"
            >
              Novedades
            </Link>
            <a
              href={`mailto:${CONTACT}?subject=Rabbitty%202027`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#E91E63] px-3.5 py-2 font-mono text-[9px] font-black uppercase tracking-wider text-white no-underline"
            >
              Hablemos <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>
      </header>

      {/* Mobile: back + section selector (desktop already has the top nav). */}
      <div className="sticky top-[57px] z-40 border-b border-white/5 bg-[#050208]/90 backdrop-blur-xl md:hidden">
        <div className="flex items-center gap-2 px-4 py-2">
          <Link
            href="/"
            aria-label="Volver a Rabbitty"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 no-underline"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <select
            aria-label="Ir a una sección del roadmap"
            value={mobileSection}
            onChange={(event) => {
              const id = event.target.value;
              setMobileSection(id);
              if (id) scrollTo(id);
            }}
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs font-bold text-white outline-none focus:border-pink-500/60"
          >
            <option value="">Ir a una sección…</option>
            <option value="tesis">La tesis</option>
            <option value="motores">Los motores</option>
            <option value="ruta">La ruta 2027</option>
            <option value="metricas">Métricas</option>
            <option value="bitacora">Bitácora y novedades</option>
          </select>
          <Link
            href="/updates"
            className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2 font-mono text-[9px] font-black uppercase tracking-wider text-white/65 no-underline"
          >
            Updates
          </Link>
        </div>
      </div>

      <main className="relative z-10">
        {/* HERO */}
        <section className="mx-auto max-w-7xl px-5 pb-16 pt-14 md:pb-24 md:pt-20">
          <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <Reveal>
                <p className="inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/10 px-3 py-1 font-mono text-[9px] font-black uppercase tracking-[0.24em] text-pink-300">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pink-400 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-pink-400" />
                  </span>
                  Documento vivo · 2026–2027
                </p>
              </Reveal>
              <Reveal delay={0.05}>
                <h1 className="mt-5 text-[2.7rem] font-black leading-[0.98] tracking-[-0.03em] md:text-7xl">
                  La red comercial
                  <span className="block bg-gradient-to-r from-pink-400 via-fuchsia-400 to-violet-400 bg-clip-text text-transparent">
                    local de Rabbitty.
                  </span>
                </h1>
              </Reveal>
              <Reveal delay={0.1}>
                <p className="mt-5 max-w-xl text-sm leading-relaxed text-white/55 md:text-base">
                  No otra app de delivery. Una red que conecta comercios, Rabbiters y capacidad
                  comercial para que una localidad entera crezca junta. Empezamos por{" "}
                  <span className="font-bold text-white">Bucerías</span>.
                </p>
              </Reveal>
              <Reveal delay={0.15}>
                <div className="mt-7 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => scrollTo("ruta")}
                    className="inline-flex items-center gap-2 rounded-full bg-[#E91E63] px-5 py-3 text-xs font-black text-white shadow-[0_0_30px_rgba(233,30,99,0.35)]"
                  >
                    Ver la ruta <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollTo("motores")}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-3 text-xs font-black text-white/80"
                  >
                    Explorar motores <Network className="h-4 w-4" />
                  </button>
                </div>
              </Reveal>

              <Reveal delay={0.2}>
                <div className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { value: 50, label: "comercios afiliados", suffix: "" },
                    { value: 30, label: "comercios activos", suffix: "" },
                    { value: 10, label: "operando en Rabbitty", suffix: "" },
                    { value: 1000, label: "Rabbiters", suffix: "" },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
                      <p className="text-2xl font-black text-white">
                        <Counter to={stat.value} suffix={stat.suffix} />
                      </p>
                      <p className="mt-1 font-mono text-[8px] font-bold uppercase tracking-wider text-white/35">
                        {stat.label}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 font-mono text-[8px] uppercase tracking-[0.18em] text-white/25">
                  Objetivo operativo Bucerías · no pronóstico
                </p>
              </Reveal>
            </div>

            <Reveal delay={0.1}>
              <div className="relative">
                <div className="absolute inset-8 rounded-full bg-pink-500/10 blur-3xl" />
                <motion.div
                  className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-black/30 p-3 backdrop-blur-xl"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.8 }}
                >
                  <EngineNetwork workstreams={workstreams} milestones={milestones} tasks={tasks} />
                </motion.div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* TESIS */}
        <section id="tesis" className="mx-auto max-w-7xl scroll-mt-32 px-5 py-16 md:py-24">
          <SectionHeading
            eyebrow="La tesis"
            title="Entrar por donde ya están los comercios."
            description="No pedimos abandonar Uber Eats, DiDi, Rappi ni el POS actual. La propuesta es otro canal de clientes, herramientas de fidelización y una plataforma que crece con el negocio."
          />
          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {[
              {
                level: "01",
                title: "Presence",
                text: "Perfil, catálogo, horarios, promociones y QR. El comercio existe en Rabbitty sin cambiar su operación.",
                icon: Compass,
              },
              {
                level: "02",
                title: "Commerce",
                text: "Pedidos directos, clientes, beneficios y membresías. Rabbitty genera operaciones reales.",
                icon: Zap,
              },
              {
                level: "03",
                title: "Operations",
                text: "POS, caja, inventario, reportes y CRM. Rabbitty se vuelve parte de la operación diaria.",
                icon: Layers3,
              },
            ].map((item, index) => (
              <Reveal key={item.title} delay={index * 0.06}>
                <motion.div
                  whileHover={{ y: -6 }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                  className="group relative h-full overflow-hidden rounded-3xl border border-white/10 bg-white/[0.035] p-6 backdrop-blur-md"
                >
                  <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-pink-500/10 blur-2xl" />
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-black tracking-[0.3em] text-white/25">
                      NIVEL {item.level}
                    </span>
                    <item.icon className="h-5 w-5 text-pink-400" />
                  </div>
                  <h3 className="mt-5 text-2xl font-black">{item.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-white/50">{item.text}</p>
                </motion.div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* MOTORES */}
        <section id="motores" className="mx-auto max-w-7xl scroll-mt-32 px-5 py-16 md:py-24">
          <SectionHeading
            eyebrow="Los motores"
            title="Cuatro piezas, una sola red."
            description="Growth adquiere, Commerce opera, Exchange distribuye y Plus retiene. La secuencia importa más que la velocidad."
          />
          <div className="mt-8 hidden md:block">
            <EngineNetwork workstreams={workstreams} milestones={milestones} tasks={tasks} />
          </div>
          <div className="mt-8">
            <WorkstreamCards workstreams={workstreams} milestones={milestones} tasks={tasks} />
          </div>
        </section>

        {/* RUTA */}
        <section id="ruta" className="mx-auto max-w-7xl scroll-mt-32 px-5 py-16 md:py-24">
          <SectionHeading
            eyebrow="La ruta"
            title="2027, mes a mes."
            description="Cada compuerta se abre con actividad medible, no con diapositivas. Filtra por trimestre y expande un hito para ver sus tareas públicas."
          />
          <div className="mt-8">
            <Timeline milestones={milestones} tasks={tasks} />
          </div>
        </section>

        {/* MÉTRICAS */}
        <section id="metricas" className="mx-auto max-w-7xl scroll-mt-32 px-5 py-16 md:py-24">
          <SectionHeading
            eyebrow="El tablero"
            title="Cómo medimos el avance."
            description="Un comercio no es activo por tener ficha. Activo = primera operación válida. Las métricas se actualizan desde el tablero privado."
          />
          <div className="mt-8">
            <MetricsGrid metrics={data.metrics} />
          </div>
          <Reveal delay={0.15}>
            <div className="mt-6 grid gap-3 md:grid-cols-3">
              {[
                { label: "Tareas públicas", value: totalTasks, icon: Target },
                { label: "En curso", value: inProgress, icon: Clock3 },
                { label: "Avance global", value: `${globalProgress}%`, icon: LineChart },
              ].map((stat) => (
                <div key={stat.label} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <stat.icon className="h-5 w-5 text-pink-400" />
                  <div>
                    <p className="text-xl font-black">{stat.value}</p>
                    <p className="font-mono text-[9px] uppercase tracking-wider text-white/35">{stat.label}</p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </section>

        {/* BITÁCORA */}
        <section id="bitacora" className="mx-auto max-w-7xl scroll-mt-32 px-5 py-16 md:py-24">
          <SectionHeading
            eyebrow="Bitácora"
            title="Lo último que ajustamos."
            description="El roadmap no es un PDF: cambia con la operación. Las notas públicas salen de la bitácora privada y las novedades se publican en /updates."
          />
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              {data.notes.length === 0 && (
                <p className="rounded-3xl border border-dashed border-white/10 px-5 py-10 text-center text-xs text-white/35">
                  Todavía no hay notas públicas. La primera actualización aparecerá aquí.
                </p>
              )}
              {data.notes.map((note, index) => (
                <Reveal key={note.id} delay={index * 0.05}>
                  <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-5 backdrop-blur-md">
                    <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-white/30">
                      <Radio className="h-3 w-3 text-pink-400" />
                      {note.createdAt
                        ? new Date(note.createdAt).toLocaleDateString("es-MX", {
                            day: "2-digit",
                            month: "long",
                            year: "numeric",
                          })
                        : "—"}
                    </div>
                    <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-white/60">{note.body}</p>
                    {note.updateSlug && (
                      <a
                        href={`${APP_URL}/updates/${note.updateSlug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 font-mono text-[9px] font-black uppercase tracking-wider text-pink-300 no-underline"
                      >
                        Ver novedad publicada <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </Reveal>
              ))}
            </div>

            <div className="space-y-3">
              <p className="font-mono text-[9px] font-black uppercase tracking-[0.22em] text-white/30">
                Novedades del producto
              </p>
              {data.updates.length === 0 && (
                <p className="rounded-3xl border border-dashed border-white/10 px-5 py-8 text-center text-xs text-white/35">
                  Sin novedades publicadas.
                </p>
              )}
              {data.updates.map((update, index) => (
                <Reveal key={update.slug} delay={index * 0.05}>
                  <a
                    href={`${APP_URL}/updates/${update.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-3xl border border-white/10 bg-white/[0.035] p-5 no-underline backdrop-blur-md transition-colors hover:border-pink-500/25"
                  >
                    <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/30">
                      {update.publishedAt
                        ? new Date(update.publishedAt).toLocaleDateString("es-MX", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "—"}
                    </p>
                    <p className="mt-1 text-sm font-black text-white">{update.title}</p>
                    {update.summary && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-white/45">{update.summary}</p>
                    )}
                    <span className="mt-3 inline-flex items-center gap-1 font-mono text-[9px] font-black uppercase tracking-wider text-pink-300">
                      Leer <ArrowRight className="h-3 w-3" />
                    </span>
                  </a>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-7xl px-5 pb-20 pt-6">
          <Reveal>
            <div className="relative overflow-hidden rounded-[2.5rem] border border-pink-500/25 bg-gradient-to-br from-pink-500/15 via-violet-500/10 to-transparent p-7 md:p-12">
              <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-pink-500/20 blur-3xl" />
              <div className="relative z-10 max-w-3xl">
                <p className="font-mono text-[9px] font-black uppercase tracking-[0.24em] text-pink-300">
                  Siguiente localidad
                </p>
                <h2 className="mt-3 text-3xl font-black leading-tight md:text-5xl">
                  ¿Construimos la siguiente red local juntos?
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-white/60">
                  Buscamos comercios fundadores, medios, hoteles, imprentas y equipos locales que
                  quieran convertir capacidad disponible en crecimiento real.
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <a
                    href={`mailto:${CONTACT}?subject=Rabbitty%202027`}
                    className="inline-flex items-center gap-2 rounded-full bg-[#E91E63] px-5 py-3 text-xs font-black text-white no-underline"
                  >
                    <Mail className="h-4 w-4" /> {CONTACT}
                  </a>
                  <Link
                    href="/updates"
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-3 text-xs font-black text-white/80 no-underline"
                  >
                    Ver novedades
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/5">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-6 text-[10px] text-white/30 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-pink-400" />
            Rabbitty · Local Growth Network · Documento vivo, no una promesa cerrada.
          </p>
          <p className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3" /> Tablero privado para el equipo
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" /> Bucerías 2027
            </span>
            <span className="inline-flex items-center gap-1">
              <Coins className="h-3 w-3" /> Fiat · Bunz · REC separados
            </span>
            <span className="inline-flex items-center gap-1">
              {data.source === "live" ? "Datos en vivo" : "Vista estratégica"}
            </span>
          </p>
        </div>
      </footer>
    </div>
  );
}

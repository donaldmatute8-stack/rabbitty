import { sql } from "drizzle-orm";
import type { Invariant } from "./ops-health";

/**
 * ── Acciones automáticas permitidas ────────────────────────────────────────
 *
 * Regla: una alerta puede disparar una acción SOLO si está en esta lista.
 * Nada destructivo, nada que mueva dinero y nada que reinicie servicios.
 *
 * Cada acción tiene cooldown y tope diario. El estado vive en memoria del
 * proceso (se reinicia al desplegar): suficiente para evitar bucles, y el
 * registro queda en el log.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { execute: (query: any) => Promise<unknown> };

const MINUTE = 60_000;

type ActionDef = {
  id: string;
  cooldownMs: number;
  maxPerDay: number;
  run: (ctx: { coreDb: Db; restaurantDb: Db }) => Promise<string>;
};

const lastRun = new Map<string, number>();
const dayCount = new Map<string, { day: string; n: number }>();

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

function canRun(def: ActionDef, now: number): boolean {
  const last = lastRun.get(def.id) ?? 0;
  if (now - last < def.cooldownMs) return false;
  const day = utcDay();
  const counter = dayCount.get(def.id);
  if (counter && counter.day === day && counter.n >= def.maxPerDay) return false;
  return true;
}

function mark(def: ActionDef, now: number) {
  lastRun.set(def.id, now);
  const day = utcDay();
  const counter = dayCount.get(def.id);
  dayCount.set(def.id, {
    day,
    n: counter && counter.day === day ? counter.n + 1 : 1,
  });
}

function actionResult(res: unknown): number {
  const r = res as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
  const rows = Array.isArray(r) ? r : r.rows ?? [];
  const first = rows[0] ?? {};
  const value = Object.values(first)[0];
  return Number(value ?? 0);
}

const ACTIONS: ActionDef[] = [
  {
    id: "cleanup_sessions",
    cooldownMs: 6 * 60 * MINUTE,
    maxPerDay: 4,
    run: async ({ coreDb }) => {
      const deleted = actionResult(
        await coreDb.execute(sql.raw(`
          with d as (
            delete from "webSessions"
            where "expiresAt" < now() - interval '7 days'
            returning 1
          )
          select count(*)::int from d
        `)),
      );
      return `sesiones borradas: ${deleted}`;
    },
  },
  {
    id: "neon_guard",
    cooldownMs: 6 * 60 * MINUTE,
    maxPerDay: 4,
    run: async () => {
      const { ensureNeonConfig } = await import("./ops-neon");
      return ensureNeonConfig();
    },
  },
  {
    id: "drain_outbox",
    cooldownMs: 10 * MINUTE,
    maxPerDay: 50,
    run: async () => {
      const base = process.env.RABBITTY_MINIAPP_URL;
      const secret = process.env.CRON_SECRET || process.env.RABBITTY_API_SECRET;
      if (!base || !secret) return "sin RABBITTY_MINIAPP_URL o secreto";
      const res = await fetch(`${base.replace(/\/$/, "")}/api/cron/notifications-worker?limit=40`, {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(20_000),
      });
      return `worker HTTP ${res.status}`;
    },
  },
];

/** Qué métrica habilita cada acción. */
const TRIGGERS: Record<string, string> = {
  cleanup_sessions: "sessions_old",
  drain_outbox: "notifications_backlog",
  neon_guard: "neon_config",
};

export async function runOpsActions({
  coreDb,
  restaurantDb,
  invariants,
}: {
  coreDb: Db;
  restaurantDb: Db;
  invariants: Invariant[];
}): Promise<Array<{ id: string; result: string }>> {
  const byMetric = new Map(invariants.map((i) => [i.metric, i]));
  const done: Array<{ id: string; result: string }> = [];
  const now = Date.now();

  for (const def of ACTIONS) {
    const metric = TRIGGERS[def.id];
    const inv = metric ? byMetric.get(metric) : null;
    if (!inv || inv.status === "ok") continue;
    if (!canRun(def, now)) continue;
    try {
      const result = await def.run({ coreDb, restaurantDb });
      mark(def, now);
      done.push({ id: def.id, result });
      console.log(`[ops-actions] ${def.id}: ${result}`);
    } catch (e) {
      console.warn(`[ops-actions] ${def.id} falló:`, e instanceof Error ? e.message : e);
    }
  }

  return done;
}

import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getCoreDb } from "@rabbitty/api/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Estado del monitoreo para revisar desde local.
 *
 * Auth: CRON_SECRET (Bearer o x-cron-secret). No expone datos de negocio,
 * solo métricas, estados y detalles técnicos.
 */
function authorized(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET || "";
  if (!expected) return false;
  const provided =
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") ||
    req.headers.get("x-cron-secret") ||
    "";
  return provided === expected;
}

type Row = Record<string, unknown>;

function rowsOf(res: unknown): Row[] {
  const r = res as { rows?: Row[] } | Row[];
  return Array.isArray(r) ? r : r.rows ?? [];
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  try {
    const db = getCoreDb();
    const state = rowsOf(
      await db.execute(sql.raw(`
        select "metric","status","detail","lastAlertAt","lastOkAt"
        from "ops_alert_state"
        order by case "status" when 'critical' then 0 when 'warn' then 1 else 2 end, "metric"
      `)),
    );

    const last = rowsOf(
      await db.execute(sql.raw(`
        select distinct on ("metric") "metric","value","status","detail","checkedAt"
        from "ops_health_snapshots"
        order by "metric", "checkedAt" desc
      `)),
    );

    const values = new Map(last.map((r) => [String(r.metric), r]));
    const invariants = state.map((s) => {
      const v = values.get(String(s.metric));
      return {
        metric: String(s.metric),
        status: String(s.status),
        value: v?.value ?? null,
        detail: s.detail ?? v?.detail ?? null,
        lastAlertAt: s.lastAlertAt ?? null,
        lastOkAt: s.lastOkAt ?? null,
        seenAt: v?.checkedAt ?? null,
      };
    });

    const counts = invariants.reduce(
      (acc, i) => {
        acc[i.status as "ok" | "warn" | "critical"] += 1;
        return acc;
      },
      { ok: 0, warn: 0, critical: 0 },
    );

    return NextResponse.json(
      {
        ok: true,
        status: counts.critical > 0 ? "critical" : counts.warn > 0 ? "warn" : "ok",
        counts,
        invariants,
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    console.error("[OPS_STATUS]", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "No disponible" }, { status: 500 });
  }
}

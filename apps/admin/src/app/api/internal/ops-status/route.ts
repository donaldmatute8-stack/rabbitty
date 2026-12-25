import { NextRequest, NextResponse } from "next/server";
import { getRestaurantDb, getCoreDb } from "@rabbitty/api/db";
import { collectInvariants } from "../../../../lib/ops-health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * ── GET /api/internal/ops-status ── lectura de invariantes para el vigía ─────
 *
 * Read-only y sin efectos secundarios: no envía alertas ni emails, no modifica
 * dedupe ni auditEntries. Reutiliza exactamente los invariantes de `ops-health`.
 * Protegido con token dedicado `OPS_READONLY_TOKEN` (header `x-ops-token`),
 * para poder dar acceso al vigía 24/7 sin exponerle `CRON_SECRET` ni la DB.
 */
export async function GET(req: NextRequest) {
  const expected = process.env.OPS_READONLY_TOKEN || "";
  if (!expected) {
    return NextResponse.json(
      { ok: false, error: "OPS_READONLY_TOKEN no configurado" },
      { status: 503 },
    );
  }
  const provided = req.headers.get("x-ops-token") || "";
  if (provided !== expected) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }

  try {
    const invariants = await collectInvariants({
      restaurantDb: getRestaurantDb(),
      coreDb: getCoreDb(),
    });
    const critical = invariants.filter((i) => i.status === "critical").length;
    const warn = invariants.filter((i) => i.status === "warn").length;
    const status = critical > 0 ? "critical" : warn > 0 ? "warn" : "ok";
    return NextResponse.json(
      {
        ok: true,
        readonly: true,
        status,
        counts: { total: invariants.length, critical, warn, ok: invariants.length - critical - warn },
        checkedAt: new Date().toISOString(),
        invariants,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message.slice(0, 200) : "Error calculando invariantes",
      },
      { status: 500 },
    );
  }
}

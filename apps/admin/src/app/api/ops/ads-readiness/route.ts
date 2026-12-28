import { NextRequest, NextResponse } from "next/server";
import { getCoreDb } from "@rabbitty/api/db";
import { evaluateAdsReadiness } from "@/lib/ads-readiness";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Estado del gate de Ads pagados (solo lectura). Auth: CRON_SECRET. */
function authorized(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET || "";
  if (!expected) return false;
  const provided =
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") ||
    req.headers.get("x-cron-secret") ||
    "";
  return provided === expected;
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }
  const readiness = await evaluateAdsReadiness(getCoreDb());
  return NextResponse.json(
    { ok: !readiness.error, ...readiness },
    { status: readiness.error ? 503 : 200, headers: { "cache-control": "no-store" } },
  );
}

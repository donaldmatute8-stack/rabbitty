import { NextRequest, NextResponse } from "next/server";
import { getGscWeeklyReport } from "@/lib/gsc-report";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Estado/prueba manual de GSC (solo lectura). Auth: CRON_SECRET. */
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
  const report = await getGscWeeklyReport();
  return NextResponse.json(
    { ok: report.configured && !report.error, ...report },
    { status: report.configured ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}

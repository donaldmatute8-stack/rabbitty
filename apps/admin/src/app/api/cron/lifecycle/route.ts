import { NextRequest, NextResponse } from "next/server";
import { getCoreDb } from "@rabbitty/api/db";
import { runLifecycle } from "@rabbitty/api/services/lifecycle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const CRON_SECRET = process.env.CRON_SECRET;

/**
 * Motor de ciclo de vida. Cada 15 min (GH Action):
 * - busca pasos vencidos por usuario,
 * - respeta 9–20 h México y 1 engagement/20 h,
 * - encola in-app/push/email y registra lifecycle_runs.
 */
export async function GET(req: NextRequest) {
  if (!CRON_SECRET || req.headers.get("Authorization") !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await runLifecycle(getCoreDb(), { limitPerStep: 60 });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("[LIFECYCLE_CRON]", error);
    return NextResponse.json({ success: false, error: "No se pudo correr el ciclo de vida" }, { status: 500 });
  }
}

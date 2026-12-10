import { NextResponse } from "next/server";
import { checkBetaReadiness } from "@rabbitty/api/services/betaReadiness";
import { isInternalAuthorized } from "@rabbitty/core/internalChannel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Estado de los criterios para abrir más allá de la beta (solo canal interno). */
export async function GET(req: Request) {
  if (!isInternalAuthorized(req.headers)) {
    return NextResponse.json({ ok: false, error: "No autorizado." }, { status: 401 });
  }
  try {
    const readiness = await checkBetaReadiness();
    return NextResponse.json(readiness, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch (error) {
    console.error("[BETA_READINESS]", error);
    return NextResponse.json({ ok: false, error: "No disponible." }, { status: 500 });
  }
}

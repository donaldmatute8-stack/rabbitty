import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/serverAuth";
import { db } from "@/db";
import { restaurantDb } from "@/db/restaurant";
import {
  listOwnerPosShifts,
  renewPosShift,
  PosShiftError,
  POS_SHIFT_EXTENSION_HOURS,
} from "@rabbitty/api/services/posShiftRenewal";
import {
  POS_SHIFT_TERMS_VERSION,
  POS_SHIFT_TERMS_TITLE,
  POS_SHIFT_TERMS_SECTIONS,
} from "@rabbitty/api/services/posShiftTerms";

function getClientIp(req: NextRequest): string | null {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

export async function GET(req: NextRequest) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("sessionId") || undefined;
    const within = searchParams.get("expiringWithinHours");
    const expiringWithinHours = within ? Number(within) : undefined;

    const shifts = await listOwnerPosShifts(db as any, restaurantDb as any, caller.id, {
      sessionId,
      expiringWithinHours:
        Number.isFinite(expiringWithinHours) && expiringWithinHours! > 0
          ? Math.min(72, Math.floor(expiringWithinHours!))
          : undefined,
    });

    return NextResponse.json({
      shifts,
      terms: {
        version: POS_SHIFT_TERMS_VERSION,
        title: POS_SHIFT_TERMS_TITLE,
        sections: POS_SHIFT_TERMS_SECTIONS,
      },
      defaultExtensionHours: POS_SHIFT_EXTENSION_HOURS,
    });
  } catch (error) {
    console.error("[business/pos-shifts GET]", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
    const termsVersion = typeof body.termsVersion === "string" ? body.termsVersion : "";
    const acceptTerms = body.acceptTerms === true;
    const expectedExpiresAt =
      typeof body.expectedExpiresAt === "string" && body.expectedExpiresAt
        ? new Date(body.expectedExpiresAt)
        : null;

    if (!sessionId) {
      return NextResponse.json({ error: "sessionId requerido" }, { status: 400 });
    }

    const renewed = await renewPosShift({
      coreDb: db as any,
      restaurantDb: restaurantDb as any,
      sessionId,
      ownerId: caller.id,
      termsVersion,
      acceptTerms,
      source: "app",
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent")?.slice(0, 500) || null,
      expectedExpiresAt:
        expectedExpiresAt && !Number.isNaN(expectedExpiresAt.getTime()) ? expectedExpiresAt : null,
    });

    return NextResponse.json({
      ok: true,
      sessionId: renewed.sessionId,
      newExpiresAt: renewed.newExpiresAt.toISOString(),
      extensionHours: renewed.extensionHours,
    });
  } catch (error) {
    if (error instanceof PosShiftError) {
      const status =
        error.code === "NOT_FOUND" ? 404 : error.code === "FORBIDDEN" ? 403 : 409;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("[business/pos-shifts POST]", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

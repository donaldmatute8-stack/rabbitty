import { NextRequest, NextResponse } from "next/server";
import { auth } from "@rabbitty/auth";
import { getCoreDb } from "@rabbitty/api/db";
import { users, ownedBusinesses, webSessions } from "@rabbitty/database-core";
import { bunzEconomicLimits } from "@rabbitty/database-restaurant/schema";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import { isGodAdminIdentity, verifyGod2faCookieValue, verifyImpersonationCookieValue, GOD_2FA_COOKIE, GOD_IMP_COOKIE } from "@rabbitty/api/services/god2fa";

const TELEGRAM_BOT_TOKEN = process.env.AUTH_TELEGRAM_BOT_TOKEN;
const ADMIN_URL = process.env.NEXT_PUBLIC_APP_URL || "https://admin.rabbitty.me";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isGodAdminIdentity(session.user.email, session.user.name)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!verifyGod2faCookieValue(request.cookies.get(GOD_2FA_COOKIE)?.value)) {
      return NextResponse.json({ error: "2FA required" }, { status: 401 });
    }
    if (verifyImpersonationCookieValue(request.cookies.get(GOD_IMP_COOKIE)?.value)) {
      return NextResponse.json({ error: "Forbidden in tenant view" }, { status: 403 });
    }

    const db = getCoreDb();

    const [dbUser] = await db.select().from(users).where(eq(users.id, session.user.id));
    if (!dbUser || dbUser.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { restaurantId } = body;
    if (!restaurantId) {
      return NextResponse.json({ error: "Missing restaurantId" }, { status: 400 });
    }

    const [business] = await db.select().from(ownedBusinesses).where(eq(ownedBusinesses.id, restaurantId));
    if (!business) {
      return NextResponse.json({ error: "Business not found" }, { status: 404 });
    }

    // Approve business and generate magic link for owner
    const qrToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(qrToken).digest("hex");

    await db.update(ownedBusinesses)
      .set({
        status: "APPROVED",
        verificationMethod: "admin_approve",
        verificationData: JSON.stringify({
          verifiedAt: new Date().toISOString(),
          approvedBy: session.user.id,
          magicToken: tokenHash,
        }),
        updatedAt: new Date(),
      })
      .where(eq(ownedBusinesses.id, restaurantId));

    // Topes del piloto para que el negocio pueda emitir/redimir Bunz.
    try {
      await db.insert(bunzEconomicLimits).values({
        affiliateId: business.id,
        pilotEnabled: true,
        periodDays: 7,
        maxEmissionBunz: 5000,
        maxRedemptionBunz: 5000,
        maxSettlementBunz: 2000,
        notes: "Aprobación admin",
      }).onConflictDoNothing();
    } catch (limitsError) {
      console.error("[VERIFY] no se pudieron crear los topes Bunz:", limitsError);
    }

    // Create web session for magic link
    const [webSession] = await db.insert(webSessions).values({
      jwtToken: tokenHash,
      userId: business.ownerId,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    }).returning();

    const magicUrl = `${ADMIN_URL}/magic?token=${qrToken}&sid=${webSession.id}`;

    // Send Telegram notification to business owner
    if (TELEGRAM_BOT_TOKEN) {
      const [owner] = await db.select().from(users).where(eq(users.id, business.ownerId));
      if (owner?.telegramId) {
        const message =
          `🎉 *¡Felicidades! Tu negocio ${business.name} ha sido aprobado.*\n\n` +
          `Ya estás listo para operar en Rabbitty. Tus clientes pueden escanear y ganar Bunz.\n\n` +
          `🔗 *Panel de Administración:*\n${ADMIN_URL}\n\n` +
          `🔑 *Tu enlace mágico (un solo clic):*\n${magicUrl}\n\n` +
          `Este enlace te conecta automáticamente. No lo compartas.\n\n` +
          `🐰 — Rabbitty Team`;

        try {
          await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: owner.telegramId, text: message, parse_mode: "Markdown", disable_web_page_preview: true }),
          });
        } catch (e) {
          console.error("Failed to send approval notification:", e);
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: "Business approved and owner notified via Telegram",
      data: { verified: true, verifiedAt: new Date().toISOString(), magicUrl },
    });
  } catch (error) {
    console.error("Business Verification Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

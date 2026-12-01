import { NextResponse } from "next/server";
import { getCoreDb } from "@rabbitty/api/db";
import { webSessions } from "@rabbitty/database-core";
import {
  generatePairingCode,
  hashPairingCode,
  pairingCodeSecret,
} from "@rabbitty/api/services/pairingCode";
import crypto from "crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";

export async function POST(req: Request) {
  try {
    const host = (req.headers.get("host") || "").toLowerCase();
    const hostname = host.split(":")[0];
    const allowedHost =
      hostname === "admin.rabbitty.me" ||
      hostname.endsWith(".rabbitty.me") ||
      hostname === "localhost" ||
      hostname === "127.0.0.1";
    const originHeader = (req.headers.get("origin") || "").toLowerCase();
    const allowedOrigin =
      !originHeader ||
      originHeader.endsWith("rabbitty.me") ||
      originHeader.includes("localhost") ||
      originHeader.includes("127.0.0.1");
    if (!allowedHost || !allowedOrigin) {
      if (process.env.NODE_ENV === "production") {
        return NextResponse.json({ error: "Origen no permitido" }, { status: 403 });
      }
    }

    const ip =
      req.headers.get("x-real-ip")?.trim() ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      null;
    const userAgent = req.headers.get("user-agent")?.slice(0, 300) || null;

    // Freno anti-abuso: un sitio de phishing no debe poder crear QRs en masa.
    if (ip) {
      try {
        const [recent] = await getCoreDb()
          .select({ n: sql<number>`count(*)::int` })
          .from(webSessions)
          .where(
            and(
              eq(webSessions.ipAddress, ip),
              gt(webSessions.createdAt, new Date(Date.now() - 60_000)),
            ),
          );
        if (Number(recent?.n ?? 0) >= 20) {
          return NextResponse.json(
            { error: "Demasiadas solicitudes. Intenta de nuevo en un minuto." },
            { status: 429 },
          );
        }
      } catch {
        // Si falla el conteo, no bloqueamos el login.
      }
    }

    const qrToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(qrToken).digest("hex");
    const db = getCoreDb();

    // Código corto opcional: mismo TTL que el QR, hash HMAC, un solo uso.
    // Si no hay secreto compartido configurado, se omite (el QR sigue solo).
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const secret = pairingCodeSecret();
    let pairingCode: string | null = null;
    let pairingCodeHash: string | null = null;
    if (secret) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generatePairingCode();
        const candidateHash = hashPairingCode(candidate, secret);
        const [clash] = await db
          .select({ id: webSessions.id })
          .from(webSessions)
          .where(
            and(
              eq(webSessions.pairingCodeHash, candidateHash),
              isNull(webSessions.userId),
              gt(webSessions.expiresAt, new Date()),
            ),
          )
          .limit(1);
        if (!clash) {
          pairingCode = candidate;
          pairingCodeHash = candidateHash;
          break;
        }
      }
    }

    const [session] = await db.insert(webSessions).values({
      id: crypto.randomUUID(),
      jwtToken: tokenHash,
      expiresAt,
      audience: "admin",
      origin: hostname || "admin.rabbitty.me",
      ipAddress: ip,
      userAgent,
      pairingCodeHash,
    }).returning();

    return NextResponse.json(
      {
        success: true,
        sessionId: session.id,
        qrToken: qrToken,
        // Se muestra una sola vez; el servidor solo conserva el HMAC.
        pairingCode,
        expiresAt: session.expiresAt,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    console.error("QR Generate Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

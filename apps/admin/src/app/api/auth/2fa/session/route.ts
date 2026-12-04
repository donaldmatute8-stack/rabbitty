import { NextResponse } from "next/server";
import { auth } from "@rabbitty/auth";
import { ADMIN_2FA_COOKIE, ADMIN_2FA_TTL_SECONDS, issueAdmin2fa } from "@/lib/admin2fa";

export const runtime = "nodejs";

/**
 * Marca la sesión actual como verificada con 2FA. Se llama SOLO después de que
 * el usuario pasó TOTP o passkey en la UI; la cookie va firmada y atada a su id.
 */
export async function POST() {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const token = issueAdmin2fa(userId);
  if (!token) {
    return NextResponse.json(
      { error: "Falta el secreto de sesión para firmar la verificación." },
      { status: 500 },
    );
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_2FA_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_2FA_TTL_SECONDS,
  });
  return res;
}

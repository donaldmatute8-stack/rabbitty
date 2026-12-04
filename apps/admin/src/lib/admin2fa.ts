import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * ── 2FA del panel (Admin/Afiliado) ──────────────────────────────────────────
 *
 * Cookie firmada que indica "esta sesión ya pasó el segundo factor". Se emite
 * SOLO después de verificar TOTP o passkey y se valida contra el usuario de la
 * sesión, así que una cookie de otra cuenta no sirve.
 *
 * El God Admin tiene su propio gate (allowlist + cookie `god2fa`).
 * La exigencia se activa con `ADMIN_2FA_ENFORCE=1` para poder probarla y
 * revertir sin desplegar.
 */

export const ADMIN_2FA_COOKIE = "admin2fa";
export const ADMIN_2FA_TTL_SECONDS = 12 * 60 * 60;

function secret(): string {
  return (
    process.env.ADMIN_2FA_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    ""
  );
}

export function issueAdmin2fa(userId: string): string | null {
  const key = secret();
  if (!key || !userId) return null;
  const exp = Math.floor(Date.now() / 1000) + ADMIN_2FA_TTL_SECONDS;
  const sig = createHmac("sha256", key).update(`${userId}.${exp}`).digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyAdmin2fa(token: string | undefined | null, userId: string): boolean {
  if (!token || !userId) return false;
  const key = secret();
  if (!key) return false;
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || !sig) return false;
  if (exp < Math.floor(Date.now() / 1000)) return false;
  const expected = createHmac("sha256", key).update(`${userId}.${exp}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function admin2faEnforced(): boolean {
  return process.env.ADMIN_2FA_ENFORCE === "1";
}

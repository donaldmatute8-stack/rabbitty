import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * ── Enlaces de pago firmados ────────────────────────────────────────────────
 *
 * El QR y el enlace de "Tu cuenta" llevan un token con caducidad para que el
 * UUID de la orden no baste por sí solo: sin token no se muestran los datos
 * de la cuenta (negocio, monto, nombre del titular).
 *
 * Formato: `<expEpoch>.<hmacBase64url>` sobre `${orderId}.${exp}`.
 * Secreto: PAY_LINK_SECRET → RABBITTY_API_SECRET → derivado de la DB. Nunca
 * sale al cliente; el token sí (es el que viaja en el enlace).
 *
 * La app nativa no necesita el token: entra con sesión y usa `/api/pay/*`.
 */

export const PAY_LINK_TTL_SECONDS = 12 * 60 * 60; // 12 h (la orden expira antes)

function payLinkSecret(): string {
  if (process.env.PAY_LINK_SECRET) return process.env.PAY_LINK_SECRET;
  if (process.env.RABBITTY_API_SECRET) return process.env.RABBITTY_API_SECRET;
  const dbUrl = process.env.CORE_DATABASE_URL || process.env.DATABASE_URL || "";
  if (dbUrl) {
    return createHash("sha256").update(`rabbitty-pay-link:${dbUrl}`).digest("hex");
  }
  return "";
}

export function payLinkBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_PAY_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://www.rabbitty.me"
  ).replace(/\/+$/, "");
}

export function signPayLink(
  orderId: string,
  ttlSeconds: number = PAY_LINK_TTL_SECONDS,
): string | null {
  const secret = payLinkSecret();
  if (!secret || !orderId) return null;
  const exp = Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds);
  const sig = createHmac("sha256", secret).update(`${orderId}.${exp}`).digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyPayLink(orderId: string, token: string | null | undefined): boolean {
  if (!orderId || !token) return false;
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || !sig) return false;
  if (exp < Math.floor(Date.now() / 1000)) return false;
  const secret = payLinkSecret();
  if (!secret) {
    console.error("[pay-link] Sin secreto configurado: no se pueden verificar enlaces.");
    return false;
  }
  const expected = createHmac("sha256", secret).update(`${orderId}.${exp}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** URL pública lista para QR, push o WhatsApp. */
export function payUrlFor(base: string, orderId: string): string {
  const token = signPayLink(orderId);
  const root = base.replace(/\/+$/, "");
  return `${root}/pay/${orderId}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
}

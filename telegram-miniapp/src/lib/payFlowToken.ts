import { createHmac, timingSafeEqual } from "node:crypto";
import { internalPaySecret } from "@/lib/internalPay";

/**
 * ── Token de flujo de pago por terceros ─────────────────────────────────────
 *
 * `/api/pay/context` emite un token corto (5 min) atado a la orden y al usuario
 * que consultó la cuenta. `/api/pay/third-party/accept` lo exige antes de
 * registrar la aceptación: así nadie puede escribir una aceptación "a ciegas"
 * para una orden ajena sin haber pasado por la pantalla de contexto.
 *
 * Se firma con el secreto interno ya compartido (`internalPaySecret`), que vive
 * sólo en el servidor y nunca llega al cliente.
 */

const TTL_SECONDS = 5 * 60;

function key(): string {
  return internalPaySecret();
}

export function signPayFlow(orderId: string, userId: string): string | null {
  const secret = key();
  if (!secret || !orderId || !userId) return null;
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const sig = createHmac("sha256", secret).update(`${orderId}|${userId}|${exp}`).digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyPayFlow(orderId: string, userId: string, token: string | null | undefined): boolean {
  if (!orderId || !userId || !token) return false;
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000) || !sig) return false;
  const secret = key();
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(`${orderId}|${userId}|${exp}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

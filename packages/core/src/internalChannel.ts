import { createHash, timingSafeEqual } from "node:crypto";

/**
 * ── Canal interno servidor-a-servidor (app → admin) ─────────────────────────
 *
 * La sesión del Rabbitter vive en la app (Bearer webSessions), que el admin no
 * reconoce como cookie. Para lecturas internas y pagos, la app firma con este
 * secreto compartido y el admin verifica.
 *
 * Derivación idéntica en ambos lados (antes vivía solo en el admin y la app):
 *   PAY_INTERNAL_SECRET → RATING_INTERNAL_SECRET → sha256("rabbitty-internal-pay:" + DB URL)
 */

export function internalChannelSecret(): string {
  if (process.env.PAY_INTERNAL_SECRET) return process.env.PAY_INTERNAL_SECRET;
  if (process.env.RATING_INTERNAL_SECRET) return process.env.RATING_INTERNAL_SECRET;
  const url = process.env.CORE_DATABASE_URL || process.env.DATABASE_URL || "";
  return url
    ? createHash("sha256").update(`rabbitty-internal-pay:${url}`).digest("hex")
    : "";
}

export function isInternalAuthorized(headers: Headers): boolean {
  const secret = internalChannelSecret();
  if (!secret) return false;
  const provided = headers.get("x-pay-secret") || "";
  try {
    return (
      provided.length === secret.length &&
      timingSafeEqual(Buffer.from(provided), Buffer.from(secret))
    );
  } catch {
    return false;
  }
}

/**
 * Identidad en el canal interno.
 *
 * La app verifica el Bearer del Rabbitter contra su propia sesión y reenvía el
 * `userId` ya autenticado; el admin NO lo toma de un body público. Este header
 * solo tiene valor detrás del secreto interno (si el secreto falla, la petición
 * se rechaza antes de leerlo).
 */
export const INTERNAL_USER_HEADER = "x-rabbitty-user";

export function internalUserId(headers: Headers): string | null {
  const value = (headers.get(INTERNAL_USER_HEADER) || "").trim();
  return /^[\w.:-]{1,128}$/.test(value) ? value : null;
}

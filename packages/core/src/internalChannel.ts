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

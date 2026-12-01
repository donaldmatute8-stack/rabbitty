import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

/**
 * ── Código corto de emparejamiento (además del QR) ──────────────────────────
 *
 * El QR sigue siendo el canal principal; el código de 6 dígitos existe para
 * pantallas donde la cámara falla o el teléfono no puede escanear.
 *
 * Reglas:
 * - Se guarda **solo el HMAC** en `webSessions.pairingCodeHash`; el código en
 *   claro se muestra una vez en el admin y nunca se registra.
 * - Expira junto con la sesión del QR (5 min) y es de un solo uso (el claim
 *   atómico limpia el hash).
 * - Debe compartirse el mismo secreto entre admin y app:
 *   `PAIRING_CODE_SECRET` (recomendado) → `BUNZY_CONNECT_SECRET` →
 *   `RABBITTY_API_SECRET`. Sin secreto no se emite código.
 * - 6 dígitos = 10^6 combinaciones. El rate limit por usuario en
 *   `/api/auth/qr/scan` es la defensa contra fuerza bruta; no sustituye al QR.
 */

const SECRET_ENVS = ["PAIRING_CODE_SECRET", "BUNZY_CONNECT_SECRET", "RABBITTY_API_SECRET"] as const;

/** Secreto compartido, o `null` si no hay uno suficientemente largo. */
export function pairingCodeSecret(): string | null {
  for (const key of SECRET_ENVS) {
    const value = process.env[key]?.trim();
    if (value && value.length >= 16) return value;
  }
  return null;
}

/** Solo dígitos; el usuario puede escribir "123 456" o "123-456". */
export function normalizePairingCode(input: string): string {
  return String(input ?? "").replace(/\D/g, "").slice(0, 6);
}

export function generatePairingCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashPairingCode(code: string, secret: string): string {
  return createHmac("sha256", secret).update(normalizePairingCode(code)).digest("hex");
}

/** Comparación en tiempo constante entre el hash esperado y el calculado. */
export function pairingCodeHashMatches(expectedHex: string, givenHex: string): boolean {
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(givenHex, "hex");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

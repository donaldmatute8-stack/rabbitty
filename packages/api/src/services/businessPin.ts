import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getCoreDb } from "../db";
import { businessPins } from "@rabbitty/database-core/schema";

/**
 * ── PIN de canjes del negocio ───────────────────────────────────────────────
 *
 * Un PIN corto (4–6 dígitos) valida un canje en el mostrador sin depender de la
 * sesión del dueño. Se guarda con salt + scrypt; nunca en claro y nunca en logs.
 * Si el negocio no tiene PIN, el flujo actual (sesión) sigue igual.
 */

const MIN_LEN = 4;
const MAX_LEN = 6;

function hashPin(pin: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

function verifyHash(pin: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(pin, salt, 32);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

export function isValidPinFormat(pin: string): boolean {
  return new RegExp(`^\\d{${MIN_LEN},${MAX_LEN}}$`).test(pin);
}

export async function setBusinessPin(input: {
  businessId: string;
  pin: string;
  updatedBy?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isValidPinFormat(input.pin)) {
    return { ok: false, error: `El PIN debe tener entre ${MIN_LEN} y ${MAX_LEN} dígitos.` };
  }
  const db = getCoreDb();
  const pinHash = hashPin(input.pin);
  await db
    .insert(businessPins)
    .values({ businessId: input.businessId, pinHash, updatedBy: input.updatedBy ?? null })
    .onConflictDoUpdate({
      target: businessPins.businessId,
      set: { pinHash, updatedBy: input.updatedBy ?? null, updatedAt: new Date() },
    });
  return { ok: true };
}

export async function hasBusinessPin(businessId: string): Promise<boolean> {
  const db = getCoreDb();
  try {
    const [row] = await db
      .select({ businessId: businessPins.businessId })
      .from(businessPins)
      .where(eq(businessPins.businessId, businessId))
      .limit(1);
    return Boolean(row);
  } catch {
    // Antes de aplicar la migración la tabla no existe: el PIN está apagado.
    return false;
  }
}

/**
 * `true` = el PIN es correcto. Si el negocio no tiene PIN devuelve `true`
 * (compatibilidad con el flujo de sesión) y el caller decide si exigirlo.
 */
export async function verifyBusinessPin(businessId: string, pin: string): Promise<boolean> {
  const db = getCoreDb();
  let row: { pinHash: string } | undefined;
  try {
    [row] = await db
      .select({ pinHash: businessPins.pinHash })
      .from(businessPins)
      .where(eq(businessPins.businessId, businessId))
      .limit(1);
  } catch {
    // Sin tabla (migración pendiente): se conserva el flujo por sesión.
    return true;
  }
  if (!row) return true;
  if (!isValidPinFormat(pin)) return false;
  return verifyHash(pin, row.pinHash);
}

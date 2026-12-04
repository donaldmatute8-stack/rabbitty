import {
  scryptSync,
  randomBytes,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
  createHash,
} from "crypto";

/**
 * ── Criptografía de aplicación ──────────────────────────────────────────────
 *
 * PIN del personal: scrypt con sal aleatoria.
 * Secretos (TOTP, CFDI/SAT, PII): cifrado simétrico con `ENCRYPTION_KEY`.
 *
 * Formatos de texto cifrado:
 *  · v1 (legacy): `<ivHex>:<cipherHex>` con AES-256-CBC. Se sigue LEYENDO.
 *  · v2 (nuevo):  `v2:<ivHex>:<tagHex>:<cipherHex>` con AES-256-GCM (autenticado).
 *
 * Fase A de la migración: se acepta v2 al leer, pero `encryptText` sigue
 * escribiendo v1 para que un rollback de código no deje filas ilegibles.
 * `encryptTextV2` queda disponible para la Fase B (cuando se cambie el escritor).
 */

export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPin(input: string, stored: string): boolean {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const hash = scryptSync(input, salt, 64).toString("hex");
  try {
    return timingSafeEqual(Buffer.from(hash), Buffer.from(key));
  } catch {
    return false;
  }
}

const ALGORITHM_V1 = "aes-256-cbc";
const ALGORITHM_V2 = "aes-256-gcm";
const V2_TAG_BYTES = 16;

function isProductionRuntime(): boolean {
  // Durante `next build` no debe fallar por la clave: no hay datos que cifrar.
  if (process.env.NEXT_PHASE === "phase-production-build") return false;
  return process.env.NODE_ENV === "production";
}

function getEncryptionKey(): Buffer {
  const envKey = process.env.ENCRYPTION_KEY;
  if (!envKey) {
    if (isProductionRuntime()) {
      // Fallar fuerte: sin clave, cualquier dato nuevo sería irrecuperable o
      // quedaría cifrado con un secreto conocido.
      throw new Error(
        "[CRYPTO] ENCRYPTION_KEY no configurada en producción. Configúrala antes de cifrar o descifrar datos.",
      );
    }
    // Solo desarrollo/test: clave determinista y aviso.
    console.warn("[CRYPTO] ENCRYPTION_KEY ausente; usando clave de desarrollo.");
    return createHash("sha256").update("rabbitty-default-dev-secret-key-32bytes").digest();
  }
  if (envKey.length === 64 && /^[0-9a-fA-F]+$/.test(envKey)) {
    return Buffer.from(envKey, "hex");
  }
  return createHash("sha256").update(envKey).digest();
}

function isV2(payload: string): boolean {
  return payload.startsWith("v2:");
}

function isLegacy(payload: string): boolean {
  const [ivHex, cipherHex] = payload.split(":");
  return Boolean(ivHex && cipherHex && /^[0-9a-f]{32}$/i.test(ivHex));
}

/** Fase A: mantiene el escritor en v1 (rollback-safe). */
export function encryptText(text: string): string {
  if (!text) return "";
  const key = getEncryptionKey();
  const iv = randomBytes(16);
  const cipher = createCipheriv(ALGORITHM_V1, key, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  return `${iv.toString("hex")}:${encrypted}`;
}

/** Formato nuevo, autenticado. Disponible para la Fase B y pruebas. */
export function encryptTextV2(text: string): string {
  if (!text) return "";
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM_V2, key, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  const tag = cipher.getAuthTag();
  return `v2:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted}`;
}

export function decryptText(encryptedText: string): string {
  if (!encryptedText) return "";

  if (isV2(encryptedText)) {
    // v2: autenticado. Un tag inválido o un payload truncado se rechazan; no
    // se devuelve texto “a medias” que pudiera usarse como secreto.
    const [, ivHex, tagHex, cipherHex] = encryptedText.split(":");
    if (!ivHex || !tagHex || !cipherHex) {
      throw new Error("[CRYPTO] Payload v2 malformado.");
    }
    const key = getEncryptionKey();
    const decipher = createDecipheriv(ALGORITHM_V2, key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    let decrypted = decipher.update(cipherHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  }

  if (isLegacy(encryptedText)) {
    // v1 legacy (CBC, sin autenticación). Se mantiene la compatibilidad para
    // no dejar ilegibles los datos ya guardados.
    const [ivHex, encryptedHex] = encryptedText.split(":");
    try {
      const key = getEncryptionKey();
      const iv = Buffer.from(ivHex!, "hex");
      const decipher = createDecipheriv(ALGORITHM_V1, key, iv);
      let decrypted = decipher.update(encryptedHex!, "hex", "utf8");
      decrypted += decipher.final("utf8");
      return decrypted;
    } catch (error) {
      // Si falta la clave en producción, el fallo debe ser visible: no se
      // devuelve el cifrado como si fuera texto plano.
      if (error instanceof Error && error.message.includes("ENCRYPTION_KEY")) throw error;
      console.warn("[CRYPTO] No se pudo descifrar un payload v1; se devuelve el valor original.", error);
      return encryptedText;
    }
  }

  // Valores que nunca se cifraron (p. ej. filas previas al cifrado).
  return encryptedText;
}

/** Utilidad para la Fase B: saber si hay que re-cifrar al leer. */
export function needsReencryption(payload: string | null | undefined): boolean {
  if (!payload) return false;
  return !isV2(payload);
}

export const CRYPTO_V2_TAG_BYTES = V2_TAG_BYTES;

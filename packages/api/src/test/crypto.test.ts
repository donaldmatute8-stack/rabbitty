import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  decryptText,
  encryptText,
  encryptTextV2,
  needsReencryption,
} from "../services/crypto";

/**
 * Fase A de la migración a AES-256-GCM:
 * - el escritor sigue en v1 (rollback-safe),
 * - el lector acepta v2,
 * - v2 rechaza manipulación,
 * - en producción sin ENCRYPTION_KEY falla en vez de usar la clave de dev.
 */
const KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("crypto de aplicación", () => {
  const originalKey = process.env.ENCRYPTION_KEY;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.ENCRYPTION_KEY = KEY;
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.ENCRYPTION_KEY;
    else process.env.ENCRYPTION_KEY = originalKey;
    process.env.NODE_ENV = originalNodeEnv;
  });

  it("v1: escribe en formato legacy y descifra", () => {
    const encrypted = encryptText("secreto-totp");
    expect(encrypted).toMatch(/^[0-9a-f]{32}:[0-9a-f]+$/i);
    expect(decryptText(encrypted)).toBe("secreto-totp");
  });

  it("v2: escribe autenticado y descifra", () => {
    const encrypted = encryptTextV2("secreto-cfdi");
    expect(encrypted.startsWith("v2:")).toBe(true);
    expect(encrypted.split(":")).toHaveLength(4);
    expect(decryptText(encrypted)).toBe("secreto-cfdi");
  });

  it("v2: rechaza un payload manipulado", () => {
    const encrypted = encryptTextV2("no-tocar");
    const [, iv, tag, ct] = encrypted.split(":");
    const flipped = (ct![0] === "a" ? "b" : "a") + ct!.slice(1);
    expect(() => decryptText(`v2:${iv}:${tag}:${flipped}`)).toThrow();
  });

  it("v2: rechaza payload malformado", () => {
    expect(() => decryptText("v2:abc")).toThrow();
  });

  it("lee valores que nunca se cifraron", () => {
    expect(decryptText("texto-plano")).toBe("texto-plano");
    expect(decryptText("")).toBe("");
  });

  it("marca v1 para re-cifrar y v2 como listo", () => {
    expect(needsReencryption(encryptText("x"))).toBe(true);
    expect(needsReencryption(encryptTextV2("x"))).toBe(false);
    expect(needsReencryption(null)).toBe(false);
  });

  it("en producción sin clave falla en lugar de usar la de desarrollo", () => {
    delete process.env.ENCRYPTION_KEY;
    process.env.NODE_ENV = "production";
    expect(() => encryptText("x")).toThrow(/ENCRYPTION_KEY/);
    expect(() => encryptTextV2("x")).toThrow(/ENCRYPTION_KEY/);
    expect(() => decryptText("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa:bbbb")).toThrow(/ENCRYPTION_KEY/);
  });
});

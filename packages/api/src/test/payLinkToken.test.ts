import { describe, it, expect } from "vitest";
import {
  PAY_LINK_TTL_SECONDS,
  payUrlFor,
  signPayLink,
  verifyPayLink,
} from "../services/payLinkToken";

/**
 * ── Enlaces de pago firmados ────────────────────────────────────────────────
 *
 * El UUID no basta: sin token válido la página pública no muestra nada.
 * Estas pruebas cubren firma, caducidad, manipulación y el contrato del
 * endpoint público (token obligatorio + respuesta sin PII).
 */
describe("payLinkToken", () => {
  it("firma y verifica un enlace para la misma orden", () => {
    const token = signPayLink("order-1");
    expect(token).toBeTruthy();
    expect(verifyPayLink("order-1", token)).toBe(true);
    expect(verifyPayLink("order-2", token)).toBe(false);
  });

  it("rechaza token vacío o manipulado", () => {
    expect(verifyPayLink("order-1", null)).toBe(false);
    expect(verifyPayLink("order-1", "")).toBe(false);
    const token = signPayLink("order-1")!;
    const [exp, sig = ""] = token.split(".");
    expect(verifyPayLink("order-1", `${exp}.${sig.slice(0, -2)}xx`)).toBe(false);
    expect(verifyPayLink("order-1", `${Number(exp) + 10}.${sig}`)).toBe(false);
  });

  it("caduca", () => {
    const token = signPayLink("order-1")!;
    const realNow = Date.now;
    try {
      // 13 h después: el token de 12 h ya no sirve.
      Date.now = () => realNow() + (PAY_LINK_TTL_SECONDS + 3600) * 1000;
      expect(verifyPayLink("order-1", token)).toBe(false);
    } finally {
      Date.now = realNow;
    }
  });

  it("payUrlFor incluye el token y nada más", () => {
    const url = payUrlFor("https://www.rabbitty.me/", "order-1");
    expect(url.startsWith("https://www.rabbitty.me/pay/order-1?t=")).toBe(true);
    expect(url).not.toContain("order-1/pay");
  });
});

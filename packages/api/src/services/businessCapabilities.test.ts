import { describe, it, expect } from "vitest";
import { resolveBusinessCapabilities } from "./businessCapabilities";

describe("resolveBusinessCapabilities", () => {
  it("POS: Rabbitty Pay activo por defecto", () => {
    const caps = resolveBusinessCapabilities({ participationModel: "POS" });
    expect(caps.rabbityPay).toBe(true);
    expect(caps.points).toBe(true);
    expect(caps.bunzPay).toBe(true);
  });

  it("LITE: Rabbitty Pay apagado por defecto, pero Bunz siempre activo", () => {
    const caps = resolveBusinessCapabilities({ participationModel: "LITE" });
    expect(caps.rabbityPay).toBe(false);
    expect(caps.points).toBe(true);
    expect(caps.bunzPay).toBe(true);
    expect(caps.canjes).toBe(true);
  });

  it("God puede activar Rabbitty Pay a un LITE", () => {
    const caps = resolveBusinessCapabilities({
      participationModel: "LITE",
      capabilities: { rabbityPay: true },
    });
    expect(caps.rabbityPay).toBe(true);
  });

  it("nunca apaga dar/cobrar/canjear Bunz", () => {
    const caps = resolveBusinessCapabilities({
      participationModel: "POS",
      capabilities: { points: false, bunzPay: false, canjes: false },
    });
    expect(caps.points).toBe(true);
    expect(caps.bunzPay).toBe(true);
    expect(caps.canjes).toBe(true);
  });

  it("el nicho puede activar membresías o reservas", () => {
    const caps = resolveBusinessCapabilities({
      participationModel: "LITE",
      nicheCapabilities: { memberships: true, reservations: true },
    });
    expect(caps.memberships).toBe(true);
    expect(caps.reservations).toBe(true);
  });

  it("ignora claves y valores desconocidos", () => {
    const caps = resolveBusinessCapabilities({
      participationModel: "POS",
      capabilities: { inventado: true, rabbityPay: "sí" as unknown as boolean },
    });
    expect(caps.rabbityPay).toBe(true);
    expect((caps as unknown as Record<string, unknown>).inventado).toBeUndefined();
  });
});

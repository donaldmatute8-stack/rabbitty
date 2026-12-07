import { describe, it, expect } from "vitest";
import {
  TAX_RATE,
  r2,
  computeOrderTotals,
  computeAccumulatedTotals,
  normalizeDeliveryAddress,
} from "./checkoutMath";

/**
 * Estas pruebas fijan la equivalencia con las expresiones que vivían en
 * `telegram-miniapp/src/app/api/pos/checkout/route.ts`. Si alguien "mejora" el
 * redondeo, esto falla: es dinero.
 */

// Copia literal de la lógica original (antes de extraerla).
const legacyR2 = (n: number) => Math.round(n * 100) / 100;
const legacyTotals = (itemsTotal: number, tip: number, deliveryFee: number) => ({
  subtotal: legacyR2(itemsTotal / (1 + 0.16)),
  tax: legacyR2(itemsTotal - itemsTotal / (1 + 0.16)),
  total: legacyR2(itemsTotal + tip + deliveryFee),
});

describe("checkoutMath", () => {
  it("mantiene el redondeo del checkout (sin EPSILON)", () => {
    expect(r2(1.005)).toBe(legacyR2(1.005));
    expect(r2(2.675)).toBe(legacyR2(2.675));
    expect(r2(-0.005)).toBe(legacyR2(-0.005));
  });

  it("totales idénticos a la fórmula original en 5.000 casos", () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 5000; i += 1) {
      const itemsTotal = Math.round(rand() * 100000) / 100;
      const tip = Math.round(rand() * 5000) / 100;
      const deliveryFee = Math.round(rand() * 3000) / 100;
      expect(computeOrderTotals({ itemsTotal, tip, deliveryFee })).toEqual(
        legacyTotals(itemsTotal, tip, deliveryFee),
      );
    }
  });

  it("acumulado idéntico (subtotal y tax derivados del total)", () => {
    for (const itemsTotal of [0.01, 1, 45, 99.99, 1234.56]) {
      const newTotal = legacyR2(itemsTotal);
      expect(computeAccumulatedTotals(itemsTotal)).toEqual({
        subtotal: legacyR2(newTotal / (1 + 0.16)),
        tax: legacyR2(newTotal - newTotal / (1 + 0.16)),
        total: newTotal,
      });
    }
  });

  it("TAX_RATE no cambia", () => {
    expect(TAX_RATE).toBe(0.16);
  });

  it("normaliza la dirección con el mismo texto y campos", () => {
    expect(normalizeDeliveryAddress(null, "Calle 1 #2, Centro")).toEqual({
      text: "Calle 1 #2, Centro",
      data: {
        street1: "Calle 1 #2, Centro",
        city: "",
        state: "",
        zip: "",
        country: "MX",
      },
    });

    expect(
      normalizeDeliveryAddress({
        street1: "Av. Reforma 123",
        street2: "Int 4",
        neighborhood: "Centro",
        city: "CDMX",
        state: "CDMX",
        zip: "06000",
        country: "mx",
        lat: 19.43,
        lng: -99.13,
      }),
    ).toEqual({
      text: "Av. Reforma 123, Int 4, Col. Centro, CDMX, CDMX 06000",
      data: {
        street1: "Av. Reforma 123",
        street2: "Int 4",
        neighborhood: "Centro",
        city: "CDMX",
        state: "CDMX",
        zip: "06000",
        country: "MX",
        lat: 19.43,
        lng: -99.13,
        phone: undefined,
        notes: undefined,
      },
    });

    expect(normalizeDeliveryAddress({ street1: "x" }, undefined)).toBeNull();
  });
});

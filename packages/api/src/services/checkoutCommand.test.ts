import { describe, it, expect } from "vitest";
import { validateOrderItems } from "./checkoutCommand";

describe("validateOrderItems", () => {
  it("acepta líneas normales", () => {
    expect(validateOrderItems([{ price: 75, quantity: 1 }])).toBeNull();
    expect(validateOrderItems([{ price: 0, quantity: 3 }])).toBeNull();
    expect(validateOrderItems([{ price: 125.5, quantity: 2 }])).toBeNull();
  });

  it("rechaza carrito vacío", () => {
    expect(validateOrderItems([])).toBeTruthy();
  });

  it("rechaza precios inválidos", () => {
    expect(validateOrderItems([{ price: -1, quantity: 1 }])).toBeTruthy();
    expect(validateOrderItems([{ price: Number.NaN, quantity: 1 }])).toBeTruthy();
    expect(validateOrderItems([{ price: Number.POSITIVE_INFINITY, quantity: 1 }])).toBeTruthy();
  });

  it("rechaza cantidades inválidas", () => {
    expect(validateOrderItems([{ price: 10, quantity: 0 }])).toBeTruthy();
    expect(validateOrderItems([{ price: 10, quantity: -2 }])).toBeTruthy();
    expect(validateOrderItems([{ price: 10, quantity: 1.5 }])).toBeTruthy();
    expect(validateOrderItems([{ price: 10, quantity: 1000 }])).toBeTruthy();
  });

  it("rechaza pedidos con demasiadas líneas", () => {
    const many = Array.from({ length: 101 }, () => ({ price: 1, quantity: 1 }));
    expect(validateOrderItems(many)).toBeTruthy();
  });
});

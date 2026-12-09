import { describe, it, expect } from "vitest";
import { isValidPinFormat } from "./businessPin";

describe("PIN de canjes", () => {
  it("acepta 4 a 6 dígitos", () => {
    expect(isValidPinFormat("1234")).toBe(true);
    expect(isValidPinFormat("123456")).toBe(true);
  });

  it("rechaza longitudes y caracteres inválidos", () => {
    expect(isValidPinFormat("123")).toBe(false);
    expect(isValidPinFormat("1234567")).toBe(false);
    expect(isValidPinFormat("12a4")).toBe(false);
    expect(isValidPinFormat("")).toBe(false);
  });
});

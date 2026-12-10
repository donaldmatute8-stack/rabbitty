import { describe, expect, it } from "vitest";
import { cycleHash } from "../services/bunzCycles";

const base = {
  businessId: "biz-1",
  periodStart: new Date("2026-12-01T00:00:00.000Z"),
  periodEnd: new Date("2027-01-01T00:00:00.000Z"),
  opening: 19,
  totals: { emitted: 134, redeemed: 0, reversals: 0, movements: 1 },
};

describe("D2.1 · huella de ciclo", () => {
  it("es determinista para el mismo contenido", () => {
    expect(cycleHash(base)).toBe(cycleHash({ ...base }));
    expect(cycleHash(base)).toHaveLength(16);
  });

  it("cambia si cambia cualquier total o la apertura", () => {
    const a = cycleHash(base);
    const b = cycleHash({ ...base, opening: 0 });
    const c = cycleHash({ ...base, totals: { ...base.totals, emitted: 133 } });
    const d = cycleHash({ ...base, totals: { ...base.totals, redeemed: 10 } });
    expect(new Set([a, b, c, d]).size).toBe(4);
  });

  it("no depende de la zona horaria del proceso", () => {
    const tz = process.env.TZ;
    process.env.TZ = "America/Mexico_City";
    const a = cycleHash(base);
    process.env.TZ = "UTC";
    const b = cycleHash(base);
    process.env.TZ = tz;
    expect(a).toBe(b);
  });
});

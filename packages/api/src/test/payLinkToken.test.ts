import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { orders, orderItems } from "@rabbitty/database-restaurant/schema";
import {
  PAY_LINK_TTL_SECONDS,
  payUrlFor,
  signPayLink,
  verifyPayLink,
} from "../services/payLinkToken";
import { createTestContext, closeTestDb, getTestDb } from "./setup";
import { paymentsRouter } from "../routers/payments";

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

describe("payments.getOrderForPayment", () => {
  const db = () => getTestDb();
  let caller: ReturnType<typeof paymentsRouter.createCaller>;
  let orderId = "";

  beforeAll(async () => {
    const ctx = await createTestContext();
    caller = paymentsRouter.createCaller(ctx);

    // Fixture: orden propia con datos personales que NO deben salir.
    const [created] = await db()
      .insert(orders)
      .values({
        branchId: "b1",
        customerId: "cust-paylink",
        customerName: "Cliente Secreto",
        customerPhone: "3220000000",
        orderType: "TO_GO",
        status: "PENDING_PAYMENT",
        subtotal: 55,
        total: 55,
      })
      .returning();
    orderId = created!.id;
  });

  afterAll(async () => {
    await db().delete(orderItems).where(eq(orderItems.orderId, orderId));
    await db().delete(orders).where(eq(orders.id, orderId));
    await closeTestDb();
  });

  it("exige token válido", async () => {
    await expect(caller.getOrderForPayment({ orderId })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.getOrderForPayment({ orderId, token: "123.abc" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("devuelve la cuenta sin PII con token válido", async () => {
    const token = signPayLink(orderId)!;
    const result = await caller.getOrderForPayment({ orderId, token });
    expect(result.order.id).toBe(orderId);
    expect(result.order.total).toBeCloseTo(55, 2);
    expect(result.order).not.toHaveProperty("customerPhone");
    expect(result.order).not.toHaveProperty("customerId");
    expect(result.order).not.toHaveProperty("customerName");
    expect(result.order).not.toHaveProperty("branchId");
    expect(result.order).not.toHaveProperty("staffId");
  });

  it("rechaza el token de otra orden", async () => {
    const otherToken = signPayLink("otra-orden")!;
    await expect(
      caller.getOrderForPayment({ orderId, token: otherToken }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

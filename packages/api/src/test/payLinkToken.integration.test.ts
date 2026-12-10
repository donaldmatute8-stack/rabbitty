import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { orders, orderItems } from "@rabbitty/database-restaurant/schema";
import { signPayLink } from "../services/payLinkToken";
import { createTestContext, closeTestDb, getTestDb } from "./setup";
import { paymentsRouter } from "../routers/payments";

/**
 * ── Contrato del endpoint público de pago (necesita base de datos) ──────────
 *
 * Va como `.integration.test.ts` porque inserta una orden y consulta con
 * Drizzle. El CI excluye esa convención (`--exclude '**\/*.integration.test.ts'`)
 * y las puras de firma viven en `payLinkToken.test.ts`.
 */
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

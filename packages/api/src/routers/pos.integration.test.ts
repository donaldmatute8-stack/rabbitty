import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { orders, orderItems } from "@rabbitty/database-restaurant/schema";
import { createTestContext, closeTestDb, getTestDb } from "../test/setup";
import { posRouter } from "./pos";

describe("POS Router — Integration", () => {
  let caller: ReturnType<typeof posRouter.createCaller>;

  beforeAll(async () => {
    const ctx = await createTestContext();
    caller = posRouter.createCaller(ctx);
  });

  afterAll(async () => {
    await closeTestDb();
  });

  describe("getTables", () => {
    it("returns all tables for branch", async () => {
      const tables = await caller.getTables();
      expect(Array.isArray(tables)).toBe(true);
      expect(tables.length).toBeGreaterThanOrEqual(12);
      expect(tables[0]).toHaveProperty("id");
      expect(tables[0]).toHaveProperty("number");
      expect(tables[0]).toHaveProperty("capacity");
    });
  });

  describe("getTable", () => {
    it("returns a single table by id", async () => {
      const tables = await caller.getTables();
      expect(tables.length).toBeGreaterThan(0);
      const first = tables[0]!;
      const result = await caller.getTable({ id: first.id });
      expect(result[0]!.id).toBe(first.id);
      expect(result[0]!.number).toBe(first.number);
    });
  });

  describe("getCategories", () => {
    it("returns menu categories", async () => {
      const categories = await caller.getCategories();
      expect(Array.isArray(categories)).toBe(true);
      expect(categories.length).toBeGreaterThanOrEqual(4);
      expect(categories[0]).toHaveProperty("name");
    });
  });

  describe("getMenuItems", () => {
    it("returns all items when no category filter", async () => {
      const items = await caller.getMenuItems({});
      expect(Array.isArray(items)).toBe(true);
      expect(items.length).toBeGreaterThanOrEqual(14);
      expect(items[0]).toHaveProperty("name");
      expect(items[0]).toHaveProperty("price");
    });

    it("returns items filtered by category", async () => {
      const items = await caller.getMenuItems({ categoryId: "c1" });
      expect(items.length).toBeGreaterThanOrEqual(4);
      items.forEach(item => {
        expect(item.categoryId).toBe("c1");
      });
    });
  });

  describe("getOrders", () => {
    it("returns orders for a table", async () => {
      const orders = await caller.getOrders({ tableId: "t2" });
      expect(Array.isArray(orders)).toBe(true);
    });

    it("returns orders filtered by status", async () => {
      const orders = await caller.getOrders({ status: "PENDING" });
      expect(Array.isArray(orders)).toBe(true);
    });
  });

  describe("getModifiers", () => {
    it("returns modifiers for a menu item", async () => {
      const modifiers = await caller.getModifiers({ itemId: "m1" });
      expect(Array.isArray(modifiers)).toBe(true);
    });
  });

  // ── Regresión: el POS debe vincular el pedido hecho desde la app ──
  // Antes solo aceptaba PENDING_PAYMENT con tableId, así que un pedido
  // TO_GO de la app (sin mesa) nunca se encontraba y "Vincular a la Orden"
  // dejaba la venta sin comanda.
  describe("ensureCustomerTab — pedido de la app", () => {
    it("vincula un PENDING_PAYMENT sin mesa con channel APP", async () => {
      const db = getTestDb();
      const items = await caller.getMenuItems({});
      expect(items.length).toBeGreaterThan(0);
      const menuItemId = items[0]!.id;
      const customerId = "cust-app-order-test";

      const [order] = await db
        .insert(orders)
        .values({
          branchId: "b1",
          customerId,
          customerName: "Cliente App",
          orderType: "TO_GO",
          status: "PENDING_PAYMENT",
          channel: "APP",
          subtotal: 55,
          total: 55,
        })
        .returning();
      expect(order?.id).toBeTruthy();

      try {
        await db.insert(orderItems).values({
          orderId: order!.id,
          menuItemId,
          quantity: 1,
          unitPrice: 55,
          totalPrice: 55,
          sortOrder: 0,
        });

        const res = await caller.ensureCustomerTab({ customerId, createIfMissing: false });
        expect(res.orderId).toBe(order!.id);
        expect(res.hasItems).toBe(true);
      } finally {
        await db.delete(orderItems).where(eq(orderItems.orderId, order!.id));
        await db.delete(orders).where(eq(orders.id, order!.id));
      }
    });

    it("no vincula un pedido de la app de otra persona", async () => {
      const db = getTestDb();
      const [order] = await db
        .insert(orders)
        .values({
          branchId: "b1",
          customerId: "otro-cliente-app",
          orderType: "TO_GO",
          status: "PENDING_PAYMENT",
          channel: "APP",
          subtotal: 30,
          total: 30,
        })
        .returning();

      try {
        const res = await caller.ensureCustomerTab({ customerId: "cust-sin-pedidos", createIfMissing: false });
        expect(res.orderId).not.toBe(order!.id);
      } finally {
        await db.delete(orders).where(eq(orders.id, order!.id));
      }
    });
  });
});


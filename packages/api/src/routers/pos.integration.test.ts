import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { orders, orderItems, payments, orderEvents, cashShifts, staff } from "@rabbitty/database-restaurant/schema";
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

  // ── Liquidar el pedido de la app SIN duplicar orden ni stock ──
  describe("directCheckout — settleExistingItems", () => {
    const db = () => getTestDb();

    async function makeAppOrder(customerId: string, total = 55) {
      const items = await caller.getMenuItems({});
      const menuItemId = items[0]!.id;
      const [order] = await db()
        .insert(orders)
        .values({
          branchId: "b1",
          customerId,
          customerName: "Cliente App",
          orderType: "TO_GO",
          status: "PENDING_PAYMENT",
          channel: "APP",
          subtotal: total,
          total,
        })
        .returning();
      await db().insert(orderItems).values({
        orderId: order!.id,
        menuItemId,
        quantity: 1,
        unitPrice: total,
        totalPrice: total,
        sortOrder: 0,
      });
      return order!;
    }

    async function cleanup(orderId: string) {
      await db().delete(payments).where(eq(payments.orderId, orderId));
      await db().delete(orderEvents).where(eq(orderEvents.orderId, orderId));
      await db().delete(orderItems).where(eq(orderItems.orderId, orderId));
      await db().delete(orders).where(eq(orders.id, orderId));
    }

    async function withOpenShift<T>(fn: () => Promise<T>): Promise<T> {
      const [member] = await db().select({ id: staff.id }).from(staff).limit(1);
      const [shift] = await db()
        .insert(cashShifts)
        .values({
          branchId: "b1",
          registerId: "MAIN",
          openingFloat: 0,
          openedByStaffId: member!.id,
          currentStaffId: member!.id,
        })
        .returning({ id: cashShifts.id });
      try {
        return await fn();
      } finally {
        await db().delete(cashShifts).where(eq(cashShifts.id, shift!.id));
      }
    }

    it("liquida la orden existente con sus productos y sin crear otra", async () => {
      const customerId = "cust-settle-test";
      const order = await makeAppOrder(customerId);
      try {
        const before = await db().select({ id: orders.id }).from(orders).where(eq(orders.customerId, customerId));
        expect(before.length).toBe(1);

        const result = await withOpenShift(() =>
          caller.directCheckout({
            orderType: "TO_GO",
            paymentMethod: "CASH",
            items: [],
            existingOrderId: order.id,
            settleExistingItems: true,
          }),
        );
        expect(result.orderId).toBe(order.id);

        const after = await db().select({ id: orders.id }).from(orders).where(eq(orders.customerId, customerId));
        expect(after.length).toBe(1); // no se duplicó

        const [paid] = await db().select({ status: orders.status }).from(orders).where(eq(orders.id, order.id));
        expect(paid?.status).toBe("COMPLETED");

        const items = await db().select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.orderId, order.id));
        expect(items.length).toBe(1); // los productos no se duplicaron

        const pays = await db().select({ method: payments.method, amount: payments.amount }).from(payments).where(eq(payments.orderId, order.id));
        expect(pays.length).toBe(1);
        expect(pays[0]?.method).toBe("CASH");
        expect(Number(pays[0]?.amount)).toBeCloseTo(55, 2);
      } finally {
        await cleanup(order.id);
      }
    });

    it("rechaza liquidar con productos en el request", async () => {
      const order = await makeAppOrder("cust-settle-items");
      try {
        await expect(
          withOpenShift(() =>
            caller.directCheckout({
              orderType: "TO_GO",
              paymentMethod: "CASH",
              items: [{ menuItemId: "m1", quantity: 1, price: 10 }],
              existingOrderId: order.id,
              settleExistingItems: true,
            }),
          ),
        ).rejects.toThrow(/SETTLE_WITH_ITEMS/);
      } finally {
        await cleanup(order.id);
      }
    });

    it("rechaza liquidar si la cuenta ya tiene pagos", async () => {
      const order = await makeAppOrder("cust-settle-paid");
      try {
        await db().insert(payments).values({ orderId: order.id, method: "CASH", amount: 10, status: "COMPLETED" });
        await expect(
          withOpenShift(() =>
            caller.directCheckout({
              orderType: "TO_GO",
              paymentMethod: "CASH",
              items: [],
              existingOrderId: order.id,
              settleExistingItems: true,
            }),
          ),
        ).rejects.toThrow(/SETTLE_WITH_PRIOR_PAYMENTS/);
      } finally {
        await cleanup(order.id);
      }
    });

    it("mantiene el bloqueo del cobro normal sobre una comanda con productos", async () => {
      const items = await caller.getMenuItems({});
      const [order] = await db()
        .insert(orders)
        .values({
          branchId: "b1",
          orderType: "TO_GO",
          status: "PENDING",
          subtotal: 20,
          total: 20,
        })
        .returning();
      await db().insert(orderItems).values({
        orderId: order!.id,
        menuItemId: items[0]!.id,
        quantity: 1,
        unitPrice: 20,
        totalPrice: 20,
        sortOrder: 0,
      });
      try {
        await expect(
          withOpenShift(() =>
            caller.directCheckout({
              orderType: "TO_GO",
              paymentMethod: "CASH",
              items: [],
              existingOrderId: order!.id,
            }),
          ),
        ).rejects.toThrow(/ya tiene productos/);
      } finally {
        await cleanup(order!.id);
      }
    });
  });
});


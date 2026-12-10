import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { router, adminOnlyProcedure } from "../trpc";
import {
  aggregatorConnections,
  aggregatorWebhookEvents,
  branches,
} from "@rabbitty/database-restaurant/schema";
import {
  setStoreStatus,
  uberEatsConfigured,
  uberEatsEnv,
} from "../services/uberEats";
import { connectMarketplace, publishMarketplaceMenu } from "../services/marketplace";

/**
 * ── Conexión con marketplaces (Uber Eats) ──────────────────────────────────
 * Sin credenciales aprobadas por Uber el módulo es inerte: `status` lo dice y
 * `syncMenu` responde con el motivo exacto. Nada de esto toca pedidos.
 */
export const uberEatsRouter = router({
  status: adminOnlyProcedure
    .input(z.object({ branchId: z.string().optional() }).optional())
    .query(async ({ ctx, input }) => {
      const branchId = input?.branchId ?? ctx.branchId;
      const [connection] = await ctx.restaurantDb
        .select()
        .from(aggregatorConnections)
        .where(
          and(
            eq(aggregatorConnections.provider, "UBER_EATS"),
            eq(aggregatorConnections.branchId, branchId),
          ),
        )
        .limit(1);

      const [branch] = await ctx.restaurantDb
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .where(eq(branches.id, branchId))
        .limit(1);

      const events = await ctx.restaurantDb
        .select({
          id: aggregatorWebhookEvents.id,
          eventType: aggregatorWebhookEvents.eventType,
          externalId: aggregatorWebhookEvents.externalId,
          processed: aggregatorWebhookEvents.processed,
          receivedAt: aggregatorWebhookEvents.receivedAt,
        })
        .from(aggregatorWebhookEvents)
        .where(eq(aggregatorWebhookEvents.provider, "UBER_EATS"))
        .orderBy(desc(aggregatorWebhookEvents.receivedAt))
        .limit(10);

      return {
        configured: uberEatsConfigured(),
        environment: uberEatsEnv(),
        // Qué falta para que Uber pueda mandarnos pedidos.
        missing: uberEatsConfigured()
          ? []
          : ["UBER_EATS_CLIENT_ID", "UBER_EATS_CLIENT_SECRET"],
        branch: branch ?? null,
        connection: connection ?? null,
        recentEvents: events,
      };
    }),

  /** Guarda (o actualiza) la tienda de Uber que corresponde a la sucursal. */
  connect: adminOnlyProcedure
    .input(
      z.object({
        storeId: z.string().min(2).max(120),
        branchId: z.string().optional(),
        deliveryMode: z.enum(["PLATFORM", "BYOC"]).default("PLATFORM"),
        autoAccept: z.boolean().default(false),
        menuSyncEnabled: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const branchId = input.branchId ?? ctx.branchId;
      // Fuente única: el mismo upsert que usa el portal del afiliado (LITE).
      const result = await connectMarketplace({
        branchId,
        storeId: input.storeId,
        deliveryMode: input.deliveryMode,
        autoAccept: input.autoAccept,
        menuSyncEnabled: input.menuSyncEnabled,
      });
      return { success: true, connectionId: result.connectionId, updated: result.updated };
    }),

  disconnect: adminOnlyProcedure
    .input(z.object({ branchId: z.string().optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const branchId = input?.branchId ?? ctx.branchId;
      await ctx.restaurantDb
        .update(aggregatorConnections)
        .set({ status: "DISABLED", updatedAt: new Date() })
        .where(
          and(
            eq(aggregatorConnections.provider, "UBER_EATS"),
            eq(aggregatorConnections.branchId, branchId),
          ),
        );
      return { success: true };
    }),

  /**
   * Publica el menú de la sucursal en Uber Eats.
   * Requiere conexión + credenciales. En sandbox sirve para validar el shape.
   */
  syncMenu: adminOnlyProcedure
    .input(z.object({ branchId: z.string().optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      const branchId = input?.branchId ?? ctx.branchId;
      // Misma publicación que usa el portal del afiliado: un solo payload.
      return publishMarketplaceMenu({ branchId });
    }),

  /** Abre o pausa la tienda en Uber (online/offline). */
  setOnline: adminOnlyProcedure
    .input(z.object({ online: z.boolean(), branchId: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      const branchId = input.branchId ?? ctx.branchId;
      const [connection] = await ctx.restaurantDb
        .select()
        .from(aggregatorConnections)
        .where(
          and(
            eq(aggregatorConnections.provider, "UBER_EATS"),
            eq(aggregatorConnections.branchId, branchId),
          ),
        )
        .limit(1);
      if (!connection?.storeId) {
        return { success: false, reason: "SIN_TIENDA" as const };
      }
      const result = await setStoreStatus(connection.storeId, input.online ? "ONLINE" : "OFFLINE");
      return {
        success: result.ok,
        reason: result.ok ? null : result.error ?? `HTTP ${result.status}`,
      };
    }),
});

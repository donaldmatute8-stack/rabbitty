import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { router, protectedProcedure } from "../trpc";
import { notifications } from "@rabbitty/database-core/schema";

/**
 * ── Notificaciones in-app del usuario (misma tabla que la app nativa) ──────
 * La app nativa ya lee `notifications` vía /api/notifications. El admin no
 * tenía campana; estas dos rutas le permiten mostrar los avisos in-app del
 * usuario autenticado y marcarlos como leídos.
 */
export const inAppNotificationsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    if (!ctx.userId) return [];
    return await ctx.coreDb
      .select({
        id: notifications.id,
        title: notifications.title,
        message: notifications.message,
        type: notifications.type,
        route: notifications.route,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, ctx.userId))
      .orderBy(desc(notifications.createdAt))
      .limit(20);
  }),

  markRead: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.userId) return { success: false };
      await ctx.coreDb
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, input.id), eq(notifications.userId, ctx.userId)));
      return { success: true };
    }),
});

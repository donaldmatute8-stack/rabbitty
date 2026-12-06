import { and, eq } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import { rabbitChairActivations, rabbitChairSlots } from "@rabbitty/database-restaurant/schema";

/**
 * ── Pase del Rabbitter en La Silla (gateway) ────────────────────────────────
 *
 * Portado de `telegram-miniapp/src/app/api/rabbit-chair/slot/route.ts`
 * (Fase 1). Solo lee: el `userId` viene ya verificado por la app por el canal
 * interno, y la consulta queda acotada a ese usuario.
 */
export async function getRabbitChairSlotPayload(userId: string, activationId: string) {
  const restaurantDb = getRestaurantDb();

  const [slot] = await restaurantDb
    .select()
    .from(rabbitChairSlots)
    .where(
      and(
        eq(rabbitChairSlots.activationId, activationId),
        eq(rabbitChairSlots.userId, userId),
      ),
    )
    .limit(1);

  if (!slot) return { slot: null };

  const [activation] = await restaurantDb
    .select({
      name: rabbitChairActivations.name,
      durationMinutes: rabbitChairActivations.durationMinutes,
      minContributionCents: rabbitChairActivations.minContributionCents,
    })
    .from(rabbitChairActivations)
    .where(eq(rabbitChairActivations.id, activationId))
    .limit(1);

  return { slot, activation: activation ?? null };
}

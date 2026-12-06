import { and, eq } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import { tables, menuItems } from "@rabbitty/database-restaurant/schema";

/**
 * ── Carta por mesa (gateway) ────────────────────────────────────────────────
 *
 * Portado de `telegram-miniapp/src/app/api/pos/menu/route.ts` (Fase 1).
 * Lector público: recibe un `tableId` y devuelve los ítems disponibles de esa
 * sucursal. Sin datos personales ni identidad.
 */
export async function getPosMenuPayload(tableId: string) {
  const restaurantDb = getRestaurantDb();

  const [table] = await restaurantDb.select().from(tables).where(eq(tables.id, tableId));
  if (!table) return null;

  const items = await restaurantDb
    .select()
    .from(menuItems)
    .where(and(eq(menuItems.branchId, table.branchId), eq(menuItems.isAvailable, true)));

  return { success: true as const, items };
}

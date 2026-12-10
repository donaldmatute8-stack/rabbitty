import { and, asc, eq } from "drizzle-orm";
import { getRestaurantDb } from "../db";
import { services } from "@rabbitty/database-restaurant/schema";

/**
 * Catálogo de servicios del afiliado (citas).
 * Reutilizable por nicho: salón, barbería, spa, consultorio.
 */
export async function listServices(businessId: string) {
  const db = getRestaurantDb();
  return db
    .select()
    .from(services)
    .where(eq(services.businessId, businessId))
    .orderBy(asc(services.sortOrder), asc(services.name));
}

export type ServiceInput = {
  name: string;
  description?: string | null;
  durationMinutes: number;
  bufferMinutes?: number;
  price: number;
  depositCents?: number;
  isActive?: boolean;
  sortOrder?: number;
};

function normalize(input: ServiceInput) {
  return {
    name: String(input.name || "").trim().slice(0, 80),
    description: input.description ? String(input.description).slice(0, 500) : null,
    durationMinutes: Math.min(480, Math.max(5, Math.round(Number(input.durationMinutes) || 30))),
    bufferMinutes: Math.min(120, Math.max(0, Math.round(Number(input.bufferMinutes) || 0))),
    price: Math.max(0, Math.round((Number(input.price) || 0) * 100) / 100),
    depositCents: Math.min(100_000, Math.max(0, Math.round(Number(input.depositCents) || 0))),
    isActive: input.isActive !== false,
    sortOrder: Math.round(Number(input.sortOrder) || 0),
  };
}

export async function createService(businessId: string, input: ServiceInput) {
  const db = getRestaurantDb();
  const data = normalize(input);
  if (data.name.length < 2) throw new Error("El nombre del servicio es obligatorio.");
  const [row] = await db
    .insert(services)
    .values({ businessId, ...data })
    .returning();
  return row;
}

export async function updateService(businessId: string, id: string, input: ServiceInput) {
  const db = getRestaurantDb();
  const data = normalize(input);
  if (data.name.length < 2) throw new Error("El nombre del servicio es obligatorio.");
  const [row] = await db
    .update(services)
    .set({ ...data, updatedAt: new Date() })
    .where(and(eq(services.id, id), eq(services.businessId, businessId)))
    .returning();
  return row ?? null;
}

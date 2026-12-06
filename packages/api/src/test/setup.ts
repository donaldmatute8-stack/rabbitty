import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as restaurantSchema from "@rabbitty/database-restaurant";
import { seed as seedRestaurantDb } from "@rabbitty/database-restaurant/seed";
import type { Context } from "../trpc";

let client: ReturnType<typeof postgres> | null = null;
let seeded = false;

export function getTestDb() {
  const url = process.env.RESTAURANT_DATABASE_URL;
  if (!url) throw new Error("RESTAURANT_DATABASE_URL not set");
  if (!client) {
    client = postgres(url);
  }
  return drizzle(client, { schema: restaurantSchema });
}

export async function ensureSeeded() {
  if (seeded) return;
  seeded = true;
  await seedRestaurantDb();
}

export async function closeTestDb() {
  if (client) await client.end();
}

export async function createTestContext() {
  await ensureSeeded();
  const db = getTestDb();
  return {
    userId: "test-user",
    user: { id: "test-user", name: "Test", email: "test@rabbitty.me" },
    restaurantDb: db,
    // Las pruebas viven en una sola base (mismo Neon): se reutiliza la conexión
    // del restaurante para las lecturas core. El cast es solo de tipos.
    coreDb: db as unknown as Context["coreDb"],
    branchId: process.env.BRANCH_ID ?? "b1",
  };
}

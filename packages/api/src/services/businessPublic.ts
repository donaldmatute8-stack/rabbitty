import { eq } from "drizzle-orm";
import { getCoreDb } from "../db";
import { ownedBusinesses } from "@rabbitty/database-core/schema";

/**
 * Negocio público para reservas: aprobado y no sandbox.
 * La app no importa el esquema; esta comprobación vive en el API.
 */
export async function getPublicBusiness(businessId: string) {
  const db = getCoreDb();
  const [biz] = await db
    .select({
      id: ownedBusinesses.id,
      name: ownedBusinesses.name,
      status: ownedBusinesses.status,
      sandbox: ownedBusinesses.sandbox,
    })
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, businessId))
    .limit(1);
  if (!biz || biz.sandbox || biz.status !== "APPROVED") return null;
  return biz;
}

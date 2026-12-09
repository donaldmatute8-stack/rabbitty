import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ownedBusinesses } from "@/db/schema";

/**
 * Negocio del caller para el portal de afiliado.
 *
 * Un ADMIN puede consultar otro negocio con `?businessId=`; el resto solo ve el
 * suyo por `ownerId`. Se centraliza para que ofertas, canjes y cualquier lector
 * del portal apliquen la misma autoridad.
 */
export async function resolveBusinessForCaller(
  callerId: string,
  role: string | null | undefined,
  businessIdFromQuery?: string | null,
) {
  if (businessIdFromQuery && role === "ADMIN") {
    const [biz] = await db
      .select()
      .from(ownedBusinesses)
      .where(eq(ownedBusinesses.id, businessIdFromQuery))
      .limit(1);
    return biz ?? null;
  }

  const [biz] = await db
    .select()
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.ownerId, callerId))
    .limit(1);
  return biz ?? null;
}

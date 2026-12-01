import { and, eq, inArray } from "drizzle-orm";
import { ownedBusinesses, niches } from "@rabbitty/database-core";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../trpc";
import {
  isMobileAdminEnabled,
  isMobileAdminGloballyEnabled,
  isMobileAdminTenantAllowed,
  mobileAdminTenantAllowlist,
} from "../services/mobileAdmin";

/**
 * ── Admin móvil de respaldo (Fase 1) ────────────────────────────────────────
 *
 * Solo lectura de capacidades. El servidor decide qué módulos puede ver el
 * tenant según su nicho (`niches.capabilities`) y su modelo de participación
 * (`POS` | `LITE`). El cliente no manda tenant/rol.
 *
 * Fase 1: solo propietario; staff y escrituras quedan para las siguientes
 * fases. El flag `MOBILE_ADMIN_V1` mantiene `/m` apagado hasta el piloto.
 */

type CapabilityMap = Record<string, unknown>;

export const mobileAdminRouter = router({
  capabilities: protectedProcedure.query(async ({ ctx }) => {
    if (!ctx.userId) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Sesión requerida." });
    }

    if (!isMobileAdminEnabled()) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "El admin móvil no está habilitado para este entorno.",
      });
    }

    // Sin rollout global, solo se consulta el negocio del piloto. Así un owner
    // con varios negocios no cae en el primero por azar (Ka13 es único).
    const allowlist = mobileAdminTenantAllowlist();
    const globallyEnabled = isMobileAdminGloballyEnabled();
    const ownerScope = eq(ownedBusinesses.ownerId, ctx.userId);
    const businessWhere =
      globallyEnabled || allowlist.length === 0
        ? ownerScope
        : and(ownerScope, inArray(ownedBusinesses.id, allowlist));

    const [business] = await ctx.coreDb
      .select({
        id: ownedBusinesses.id,
        name: ownedBusinesses.name,
        niche: ownedBusinesses.niche,
        participationModel: ownedBusinesses.participationModel,
        package: ownedBusinesses.package,
        status: ownedBusinesses.status,
        sandbox: ownedBusinesses.sandbox,
      })
      .from(ownedBusinesses)
      .where(businessWhere)
      .limit(1);

    if (!business) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Solo el propietario del negocio puede usar el admin móvil.",
      });
    }

    if (!isMobileAdminTenantAllowed(business.id)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "El admin móvil no está habilitado para este negocio.",
      });
    }

    let capabilities: CapabilityMap = {};
    if (business.niche) {
      const [niche] = await ctx.coreDb
        .select({ capabilities: niches.capabilities })
        .from(niches)
        .where(eq(niches.id, business.niche))
        .limit(1);
      capabilities = (niche?.capabilities as CapabilityMap) ?? {};
    }

    const isPos = business.participationModel === "POS";
    const modules: string[] = ["home", "catalog", "clients", "reports", "settings"];
    const add = (module: string) => {
      if (!modules.includes(module)) modules.push(module);
    };

    if (isPos) {
      add("orders");
      add("staff");
    }
    if (capabilities.services) {
      add("services");
      add("bookings");
    }
    if (capabilities.memberships) add("memberships");
    if (capabilities.inventory) add("inventory");
    if (capabilities.reservations) add("bookings");

    const tenantType = isPos
      ? capabilities.services
        ? "SERVICES"
        : "RESTAURANT"
      : "LITE";

    return {
      business,
      tenantType,
      capabilities,
      mobileModules: modules,
      roleScope: "OWNER" as const,
      stepUp: "passkey" as const,
      flags: {
        // `mobileAdminV1` conserva el significado histórico (rollout global);
        // `mobileAdminEnabled` refleja el acceso real del tenant por allowlist.
        mobileAdminV1: globallyEnabled,
        mobileAdminEnabled: true,
      },
    };
  }),
});

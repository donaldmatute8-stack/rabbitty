import { eq } from "drizzle-orm";
import { ownedBusinesses, niches } from "@rabbitty/database-core";
import { branches, restaurants } from "@rabbitty/database-restaurant";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, type Context } from "../trpc";
import {
  isMobileAdminEnabled,
  isMobileAdminGloballyEnabled,
  isMobileAdminTenantAllowed,
  mobileAdminTenantAllowlist,
} from "../services/mobileAdmin";

/**
 * ── Admin móvil de respaldo (Fase 1/2) ──────────────────────────────────────
 *
 * Solo lectura de capacidades y datos del negocio. El servidor decide qué
 * módulos puede ver el tenant según su nicho (`niches.capabilities`) y su
 * modelo de participación (`POS` | `LITE`). El cliente no manda tenant/rol.
 *
 * Acceso:
 * - Dueño del negocio (cualquiera de sus negocios, priorizando el allowlist).
 * - Staff con rol MANAGER o ADMIN, resuelto por su sucursal.
 * - Negocios APPROVED/VERIFIED y no sandbox entran sin activación manual.
 *   Sandbox/archivados solo por allowlist (pilotos).
 */

type CapabilityMap = Record<string, unknown>;

const BUSINESS_COLUMNS = {
  id: ownedBusinesses.id,
  name: ownedBusinesses.name,
  niche: ownedBusinesses.niche,
  participationModel: ownedBusinesses.participationModel,
  package: ownedBusinesses.package,
  status: ownedBusinesses.status,
  sandbox: ownedBusinesses.sandbox,
} as const;

type MobileBusiness = {
  id: string;
  name: string;
  niche: string | null;
  participationModel: string;
  package: string | null;
  status: string;
  sandbox: boolean;
};

type RoleScope = "OWNER" | "MANAGER" | "ADMIN";

function denialMessage(business: { sandbox?: boolean | null; status?: string | null }): string {
  if (business.sandbox) {
    return "El admin móvil no está habilitado para este negocio de prueba.";
  }
  return "El admin móvil se habilita cuando el negocio está aprobado o verificado.";
}

/** El allowlist manda; si no, el primer negocio elegible; si no, uno real para el mensaje. */
function pickBusiness(rows: MobileBusiness[]): MobileBusiness | undefined {
  const allowlist = new Set(mobileAdminTenantAllowlist());
  return (
    rows.find((row) => allowlist.has(row.id)) ??
    rows.find((row) => isMobileAdminTenantAllowed(row)) ??
    rows.find((row) => !row.sandbox) ??
    rows[0]
  );
}

/** Negocio del staff a través de su sucursal (nunca desde el body). */
async function resolveStaffBusinessId(ctx: Context): Promise<string | null> {
  if (!ctx.staffBranchId) return null;
  const [branch] = await ctx.restaurantDb
    .select({ restaurantId: branches.restaurantId })
    .from(branches)
    .where(eq(branches.id, ctx.staffBranchId))
    .limit(1);
  if (!branch?.restaurantId) return null;
  const [restaurant] = await ctx.restaurantDb
    .select({ businessId: restaurants.businessId })
    .from(restaurants)
    .where(eq(restaurants.id, branch.restaurantId))
    .limit(1);
  return restaurant?.businessId ?? null;
}

async function resolveMobileBusiness(
  ctx: Context,
): Promise<{ business: MobileBusiness; roleScope: RoleScope }> {
  if (!isMobileAdminEnabled()) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "El admin móvil está apagado temporalmente.",
    });
  }
  if (!ctx.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sesión requerida." });
  }

  // 1) Dueño: manda la propiedad, aunque también tenga fila de staff.
  const owned = await ctx.coreDb
    .select(BUSINESS_COLUMNS)
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.ownerId, ctx.userId));

  if (owned.length > 0) {
    const business = pickBusiness(owned);
    if (!business) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "No encontramos un negocio asociado a tu cuenta.",
      });
    }
    if (!isMobileAdminTenantAllowed(business)) {
      throw new TRPCError({ code: "FORBIDDEN", message: denialMessage(business) });
    }
    return { business, roleScope: "OWNER" };
  }

  // 2) Gerente/administrador de sucursal.
  if (ctx.staffRole !== "MANAGER" && ctx.staffRole !== "ADMIN") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Solo el dueño, un gerente o un administrador pueden usar el admin móvil.",
    });
  }

  const businessId = await resolveStaffBusinessId(ctx);
  if (!businessId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Tu cuenta no tiene un negocio asignado.",
    });
  }

  const [business] = await ctx.coreDb
    .select(BUSINESS_COLUMNS)
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, businessId))
    .limit(1);

  if (!business) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "No encontramos el negocio de tu sucursal.",
    });
  }
  if (!isMobileAdminTenantAllowed(business)) {
    throw new TRPCError({ code: "FORBIDDEN", message: denialMessage(business) });
  }

  return {
    business,
    roleScope: ctx.staffRole === "ADMIN" ? "ADMIN" : "MANAGER",
  };
}

export const mobileAdminRouter = router({
  capabilities: protectedProcedure.query(async ({ ctx }) => {
    const { business, roleScope } = await resolveMobileBusiness(ctx);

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
      roleScope,
      stepUp: "passkey" as const,
      flags: {
        mobileAdminV1: isMobileAdminGloballyEnabled(),
        mobileAdminEnabled: true,
      },
    };
  }),

  /**
   * Perfil del negocio para la pantalla móvil de Configuración.
   *
   * No reutiliza `settings.getBusinessProfile` porque ese busca por `ownerId`
   * y un gerente no es dueño. Aquí el negocio sale del mismo resolver que
   * `capabilities` (propiedad o sucursal del staff).
   */
  businessProfile: protectedProcedure.query(async ({ ctx }) => {
    const { business } = await resolveMobileBusiness(ctx);
    const [profile] = await ctx.coreDb
      .select({
        id: ownedBusinesses.id,
        name: ownedBusinesses.name,
        category: ownedBusinesses.category,
        description: ownedBusinesses.description,
        address: ownedBusinesses.address,
        website: ownedBusinesses.website,
        activeDays: ownedBusinesses.activeDays,
        startTime: ownedBusinesses.startTime,
        endTime: ownedBusinesses.endTime,
        timezone: ownedBusinesses.timezone,
        rewardPercentage: ownedBusinesses.rewardPercentage,
        gallery: ownedBusinesses.gallery,
        logoUrl: ownedBusinesses.logoUrl,
      })
      .from(ownedBusinesses)
      .where(eq(ownedBusinesses.id, business.id))
      .limit(1);
    return { business: profile ?? null };
  }),
});

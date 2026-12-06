import { and, desc, eq, gt, gte, inArray } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";
import { ownedBusinesses, affiliateCampaigns } from "@rabbitty/database-core/schema";
import {
  branches,
  restaurants,
  cashShifts,
} from "@rabbitty/database-restaurant/schema";
import { resolveBusinessCover } from "@rabbitty/core/businessCover";
import { isBusinessOpen } from "@rabbitty/core/openHours";
import { resolveMapOpenState } from "@rabbitty/core/mapOpenState";

/**
 * ── Lectura del feed (gateway) ──────────────────────────────────────────────
 *
 * Antes vivía en `telegram-miniapp/src/app/api/feed/route.ts` con acceso
 * directo a la base. Ahora el API es el dueño de la lectura; la app la pide
 * por el canal interno (Fase 1). La lógica es la misma, movida tal cual.
 */

const parseSafeJson = <T,>(str: string | null | undefined, fallback: T): T => {
  if (!str) return fallback;
  try {
    return JSON.parse(str) as T;
  } catch {
    return fallback;
  }
};

export type FeedItemPayload = {
  id: string;
  user: string;
  device: string;
  category: string;
  time: string;
  label: string;
  bunz: number;
  reward_percentage: number;
  rewardPercentage: number;
  hasBoost: boolean;
  boostHeadline?: string;
  givesBunz: boolean | null;
  acceptsBunz: boolean | null;
  bunzBalance: number;
  hasStockOffer: boolean;
  distance: number;
  imageUrl: string;
  logoUrl?: string;
  lat: number | null;
  lng: number | null;
  hops: number;
  savedCount: number;
  sharedCount: number;
  activeDays: number[];
  startTime: string | null;
  endTime: string | null;
  timezone: string | null;
  scheduleOpen: boolean;
  cashShiftOpen: boolean | null;
  openState: ReturnType<typeof resolveMapOpenState>;
};

export async function getFeedPayload(): Promise<{ success: true; data: FeedItemPayload[] }> {
  const db = getCoreDb();
  const restaurantDb = getRestaurantDb();

  const businesses = await db
    .select()
    .from(ownedBusinesses)
    .where(and(eq(ownedBusinesses.status, "APPROVED"), eq(ownedBusinesses.sandbox, false)))
    .orderBy(desc(ownedBusinesses.createdAt))
    .limit(100);

  const businessIds = businesses.map((b) => b.id);
  const boostMap = new Map<string, { rewardPercentage: number; headline: string }>();

  let openShiftByBusiness: Set<string> | null = null;
  let hasPosByBusiness: Set<string> | null = null;
  if (businessIds.length > 0) {
    try {
      const [openShifts, posRows] = await Promise.all([
        restaurantDb
          .select({
            businessId: restaurants.businessId,
            branchName: branches.name,
            isActive: branches.isActive,
          })
          .from(cashShifts)
          .innerJoin(branches, eq(branches.id, cashShifts.branchId))
          .innerJoin(restaurants, eq(restaurants.id, branches.restaurantId))
          .where(and(inArray(restaurants.businessId, businessIds), eq(cashShifts.status, "OPEN"))),
        restaurantDb
          .select({ businessId: restaurants.businessId })
          .from(restaurants)
          .where(inArray(restaurants.businessId, businessIds)),
      ]);
      openShiftByBusiness = new Set(
        openShifts
          .filter(
            (r) =>
              r.isActive !== false &&
              !/sandbox|entrenamiento|prueba|test/i.test(r.branchName || ""),
          )
          .map((r) => r.businessId),
      );
      hasPosByBusiness = new Set(posRows.map((r) => r.businessId));
    } catch (shiftErr) {
      console.error("[READS_FEED] no se pudo leer el estado de caja:", shiftErr);
    }
  }

  if (businessIds.length > 0) {
    const now = new Date();
    const activeCampaigns = await db
      .select()
      .from(affiliateCampaigns)
      .where(
        and(
          inArray(affiliateCampaigns.businessId, businessIds),
          eq(affiliateCampaigns.campaignType, "FLASH_OFFER"),
          eq(affiliateCampaigns.status, "ACTIVE"),
          gt(affiliateCampaigns.expiresAt, now),
          gte(affiliateCampaigns.rewardPercentage, 10),
        ),
      );
    for (const ac of activeCampaigns) {
      const cur = boostMap.get(ac.businessId);
      if (!cur || ac.rewardPercentage > cur.rewardPercentage) {
        boostMap.set(ac.businessId, {
          rewardPercentage: ac.rewardPercentage,
          headline: ac.headline || ac.title,
        });
      }
    }
  }

  const data: FeedItemPayload[] = businesses.map((b) => {
    const imageUrl = resolveBusinessCover({
      id: b.id,
      gallery: b.gallery,
      category: b.category,
    });
    const activeDays = parseSafeJson<number[]>(b.activeDays, [1, 2, 3, 4, 5, 6, 7]);
    const boost = boostMap.get(b.id);
    const effectiveReward = boost
      ? Math.max(b.rewardPercentage, boost.rewardPercentage)
      : b.rewardPercentage;

    const scheduleOpen = isBusinessOpen(b);
    const scheduleOnly = b.participationModel === "LITE";
    const hasPos = hasPosByBusiness?.has(b.id) ?? false;
    const stateKnown = openShiftByBusiness !== null && hasPosByBusiness !== null;
    const cashShiftOpen = hasPos
      ? openShiftByBusiness
        ? openShiftByBusiness.has(b.id)
        : null
      : null;
    const openState = resolveMapOpenState({
      scheduleOpen,
      scheduleOnly,
      hasPos,
      cashShiftOpen,
      stateKnown,
    });

    return {
      id: b.id,
      user: b.name,
      device: b.category || "General",
      category: b.category || "General",
      time: "Reciente",
      label: "Cerca",
      bunz: effectiveReward,
      reward_percentage: effectiveReward,
      rewardPercentage: effectiveReward,
      hasBoost: Boolean(boost),
      boostHeadline: boost?.headline,
      givesBunz: b.givesBunz,
      acceptsBunz: b.acceptsBunz,
      bunzBalance: b.bunzBalance || 0,
      hasStockOffer: Boolean(b.acceptsBunz && (b.bunzBalance || 0) >= 5),
      distance: 0,
      imageUrl,
      logoUrl: b.logoUrl ? `/api/business/logo/${b.id}` : undefined,
      lat: b.lat,
      lng: b.lng,
      hops: b.hops || 0,
      savedCount: b.savedCount || 0,
      sharedCount: b.sharedCount || 0,
      activeDays,
      startTime: b.startTime,
      endTime: b.endTime,
      timezone: b.timezone,
      scheduleOpen,
      cashShiftOpen,
      openState,
    };
  });

  return { success: true, data };
}

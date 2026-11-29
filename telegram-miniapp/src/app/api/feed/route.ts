import { NextResponse } from 'next/server';
import { db } from '@/db';

import { ownedBusinesses, affiliateCampaigns } from '@/db/schema';
import { desc, eq, inArray, and, gt, gte } from 'drizzle-orm';
import { restaurantDb } from '@/db/restaurant';
import { branches, restaurants, cashShifts } from '@rabbitty/database-restaurant/schema';
import { resolveBusinessCover } from '@/lib/businessCover';
import { isBusinessOpen } from '@/lib/chat';
import { withinExtendedGraceForBusiness } from '@/lib/orderingStatus';

// H-COVER-SSOT: el feed es dato vivo (cover/negocios cambian). Sin esto Next
// puede servir la respuesta cacheada del build y la portada nueva no aparece.
export const dynamic = 'force-dynamic';

const parseSafeJson = <T>(str: string | null | undefined, fallback: T): T => {
  if (!str) return fallback;
  try {
    return JSON.parse(str) as T;
  } catch {
    return fallback;
  }
};

export async function GET() {
  try {
    // Los negocios sandbox (demo, pruebas del fundador) viven en la misma tabla
    // pero NO son parte del catálogo público. Antes Ka13 y Bull Box aparecían a
    // usuarios reales porque solo se filtraba por status.
    const businesses = await db.select().from(ownedBusinesses)
      .where(and(eq(ownedBusinesses.status, 'APPROVED'), eq(ownedBusinesses.sandbox, false)))
      .orderBy(desc(ownedBusinesses.createdAt))
      .limit(100);

    const businessIds = businesses.map(b => b.id);
    const boostMap = new Map<string, { rewardPercentage: number; headline: string }>();

    // ── Estado operativo (horario + caja) ────────────────────────────────────
    // El mapa mostraba "Abierto" mirando SOLO el horario, así que un local con
    // el turno de caja cerrado seguía pintado como abierto. Se consulta en una
    // sola pasada qué sucursales tienen caja abierta. Si la DB de restaurante
    // falla, el estado queda `undefined` (desconocido) en vez de inventar
    // "cerrado": el mapa enseña el pin normal sin badge.
    let openShiftByBusiness: Set<string> | null = null;
    // Qué negocios tienen restaurante/POS: solo esos dependen de la caja.
    // Un negocio LITE (solo Bunz) no tiene turnos y debe evaluarse por horario.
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
            .where(and(inArray(restaurants.businessId, businessIds), eq(cashShifts.status, 'OPEN'))),
          restaurantDb
            .select({ businessId: restaurants.businessId })
            .from(restaurants)
            .where(inArray(restaurants.businessId, businessIds)),
        ]);
        // Una caja abierta en una sucursal sandbox/archivada no hace "abierto"
        // al negocio: misma regla que discover y el checkout.
        openShiftByBusiness = new Set(
          openShifts
            .filter((r) => r.isActive !== false && !/sandbox|entrenamiento|prueba|test/i.test(r.branchName || ''))
            .map((r) => r.businessId),
        );
        hasPosByBusiness = new Set(posRows.map((r) => r.businessId));
      } catch (shiftErr) {
        console.error('[FEED] no se pudo leer el estado de caja:', shiftErr);
      }
    }

    if (businessIds.length > 0) {
      const now = new Date();
      const activeCampaigns = await db.select().from(affiliateCampaigns)
        .where(
          and(
            inArray(affiliateCampaigns.businessId, businessIds),
            eq(affiliateCampaigns.campaignType, 'FLASH_OFFER'),
            eq(affiliateCampaigns.status, 'ACTIVE'),
            gt(affiliateCampaigns.expiresAt, now),
            // Piso económico: sin ofertas flash por debajo del 10%
            gte(affiliateCampaigns.rewardPercentage, 10),
          )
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

    const feedItems = businesses.map((b) => {
      // Misma fuente que la página del afiliado y el OG (H-COVER-SSOT).
      const imageUrl = resolveBusinessCover({
        id: b.id,
        gallery: b.gallery,
        category: b.category,
      });
      const activeDays = parseSafeJson<number[]>(b.activeDays, [1, 2, 3, 4, 5, 6, 7]);
      const boost = boostMap.get(b.id);
      const effectiveReward = boost ? Math.max(b.rewardPercentage, boost.rewardPercentage) : b.rewardPercentage;

      // Estado content-aware: mismo criterio que la ficha y el checkout.
      const scheduleOpen = isBusinessOpen(b);
      const scheduleOnly = b.participationModel === 'LITE';
      const hasPos = hasPosByBusiness?.has(b.id) ?? false;
      const stateKnown = openShiftByBusiness !== null && hasPosByBusiness !== null;
      const cashShiftOpen = hasPos
        ? (openShiftByBusiness ? openShiftByBusiness.has(b.id) : null)
        : null;
      let openState: 'OPEN' | 'NO_TILL' | 'EXTENDED' | 'CLOSED' | undefined;
      if (scheduleOnly) {
        // Solo perfil Bunz: manda el horario, no la caja.
        openState = scheduleOpen ? 'OPEN' : 'CLOSED';
      } else if (!stateKnown) {
        openState = undefined; // DB de restaurante caída: no inventar estado
      } else if (!hasPos) {
        // Sin POS no hay turno de caja: se evalúa por horario.
        openState = scheduleOpen ? 'OPEN' : 'CLOSED';
      } else if (scheduleOpen && cashShiftOpen) {
        openState = 'OPEN';
      } else if (scheduleOpen && !cashShiftOpen) {
        openState = 'NO_TILL';
      } else if (!scheduleOpen && cashShiftOpen && withinExtendedGraceForBusiness(b)) {
        openState = 'EXTENDED';
      } else {
        openState = 'CLOSED';
      }

      return {
        id: b.id,
        user: b.name,
        device: b.category || 'General',
        category: b.category || 'General',
        time: 'Reciente',
        label: 'Cerca',
        bunz: effectiveReward,
        reward_percentage: effectiveReward,
        rewardPercentage: effectiveReward,
        hasBoost: !!boost,
        boostHeadline: boost?.headline,
        givesBunz: b.givesBunz,
        acceptsBunz: b.acceptsBunz,
        bunzBalance: b.bunzBalance || 0,
        hasStockOffer: Boolean(b.acceptsBunz && (b.bunzBalance || 0) >= 5),
        distance: 0,
        imageUrl,
        logo_base64: b.logoUrl,
        logoUrl: b.logoUrl,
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

    return NextResponse.json({ success: true, data: feedItems });
  } catch (error: unknown) {
    console.error('Feed API Error:', error);
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: 'Internal server error', message }, { status: 500 });
  }
}

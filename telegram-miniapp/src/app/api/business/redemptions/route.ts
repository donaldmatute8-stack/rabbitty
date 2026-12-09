import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { businessOffers, offerRedemptions, users } from '@/db/schema';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { resolveBusinessForCaller } from '@/lib/businessAccess';

/**
 * ── Historial de canjes del negocio ─────────────────────────────────────────
 *
 * Lo que el comercio ya validó (o tiene reservado) con su código. Solo lectura,
 * acotado a su negocio y sin datos personales más allá del nombre del Rabbitter.
 */
export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ success: false, error: 'Inicia sesión.' }, { status: 401 });
    }

    const biz = await resolveBusinessForCaller(
      caller.id,
      caller.role,
      new URL(req.url).searchParams.get('businessId'),
    );
    if (!biz) {
      return NextResponse.json({ success: false, error: 'No encontramos tu negocio.' }, { status: 404 });
    }

    const rows = await db
      .select({
        id: offerRedemptions.id,
        code: offerRedemptions.code,
        bunzCost: offerRedemptions.bunzCost,
        status: offerRedemptions.status,
        reservedAt: offerRedemptions.reservedAt,
        expiresAt: offerRedemptions.expiresAt,
        validatedAt: offerRedemptions.validatedAt,
        offerTitle: businessOffers.title,
        customerName: users.firstName,
      })
      .from(offerRedemptions)
      .leftJoin(businessOffers, eq(businessOffers.id, offerRedemptions.offerId))
      .leftJoin(users, eq(users.id, offerRedemptions.userId))
      .where(eq(offerRedemptions.businessId, biz.id))
      .orderBy(desc(offerRedemptions.createdAt))
      .limit(50);

    return NextResponse.json(
      {
        success: true,
        business: { id: biz.id, name: biz.name, participationModel: biz.participationModel },
        redemptions: rows.map((row) => ({
          id: row.id,
          code: row.code,
          bunzCost: Number(row.bunzCost || 0),
          status: row.status,
          reservedAt: row.reservedAt,
          expiresAt: row.expiresAt,
          validatedAt: row.validatedAt,
          offerTitle: row.offerTitle || 'Oferta',
          customerName: row.customerName || 'Rabbitter',
        })),
      },
      { headers: { 'cache-control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[BUSINESS_REDEMPTIONS]', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: 'No se pudo cargar el historial.' },
      { status: 500 },
    );
  }
}

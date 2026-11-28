import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { releaseSubscribers } from '@/db/schema';

export const runtime = 'nodejs';

/** Doble opt-in: confirma el correo y vuelve a /updates. */
export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get('token') || '';
  const base = 'https://app.rabbitty.me/updates';
  if (!token) return NextResponse.redirect(`${base}?subscribe=invalid`, 302);

  try {
    const updated = await db
      .update(releaseSubscribers)
      .set({ status: 'CONFIRMED', confirmedAt: new Date(), unsubscribedAt: null })
      .where(eq(releaseSubscribers.confirmToken, token))
      .returning({ id: releaseSubscribers.id });
    return NextResponse.redirect(updated.length ? `${base}?subscribed=1` : `${base}?subscribe=invalid`, 302);
  } catch (error) {
    console.error('[UPDATES_CONFIRM]', error);
    return NextResponse.redirect(`${base}?subscribe=error`, 302);
  }
}

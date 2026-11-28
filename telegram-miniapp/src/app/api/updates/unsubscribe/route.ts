import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { releaseSubscribers, users } from '@/db/schema';
import { sql } from 'drizzle-orm';

export const runtime = 'nodejs';

/** Baja de la lista de novedades (enlace de cada correo). */
export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get('token') || '';
  const base = 'https://app.rabbitty.me/updates';
  if (!token) return NextResponse.redirect(`${base}?unsubscribe=invalid`, 302);

  try {
    const updated = await db
      .update(releaseSubscribers)
      .set({ status: 'UNSUBSCRIBED', unsubscribedAt: new Date() })
      .where(eq(releaseSubscribers.unsubscribeToken, token))
      .returning({ id: releaseSubscribers.id, email: releaseSubscribers.email });
    if (updated[0]?.email) {
      await db
        .update(users)
        .set({ emailNotifications: false, updatedAt: new Date() })
        .where(sql`lower(${users.email}) = lower(${updated[0].email})`)
        .catch(() => undefined);
    }
    return NextResponse.redirect(updated.length ? `${base}?unsubscribed=1` : `${base}?unsubscribe=invalid`, 302);
  } catch (error) {
    console.error('[UPDATES_UNSUBSCRIBE]', error);
    return NextResponse.redirect(`${base}?unsubscribe=error`, 302);
  }
}

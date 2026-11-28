import { NextResponse, type NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { lifecycleRuns, releaseSubscribers, users } from '@/db/schema';
import { sql } from 'drizzle-orm';

export const runtime = 'nodejs';

/**
 * Baja desde un correo de lifecycle. Desactiva email y registra la baja en el
 * run (métrica por paso). El token es propio del run.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const run = url.searchParams.get('run') || '';
  const token = url.searchParams.get('token') || '';
  const base = 'https://app.rabbitty.me';

  if (!run || !token) return NextResponse.redirect(`${base}/updates?unsubscribe=invalid`, 302);

  try {
    const [row] = await db
      .select({
        id: lifecycleRuns.id,
        userId: lifecycleRuns.userId,
        unsubscribeToken: lifecycleRuns.unsubscribeToken,
        email: users.email,
      })
      .from(lifecycleRuns)
      .leftJoin(users, eq(users.id, lifecycleRuns.userId))
      .where(and(eq(lifecycleRuns.id, run), eq(lifecycleRuns.unsubscribeToken, token)))
      .limit(1);
    if (!row) return NextResponse.redirect(`${base}/updates?unsubscribe=invalid`, 302);

    await db.update(lifecycleRuns).set({ unsubscribedAt: new Date() }).where(eq(lifecycleRuns.id, row.id));
    await db.update(users).set({ emailNotifications: false, updatedAt: new Date() }).where(eq(users.id, row.userId));
    if (row.email) {
      await db
        .update(releaseSubscribers)
        .set({ status: 'UNSUBSCRIBED', unsubscribedAt: new Date() })
        .where(sql`lower(${releaseSubscribers.email}) = lower(${row.email})`)
        .catch(() => undefined);
    }

    return NextResponse.redirect(`${base}/settings?section=notifications&unsubscribed=1`, 302);
  } catch {
    return NextResponse.redirect(`${base}/updates?unsubscribe=error`, 302);
  }
}

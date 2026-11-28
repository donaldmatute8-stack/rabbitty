import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { lifecycleRuns } from '@/db/schema';

export const runtime = 'nodejs';

/** Click del CTA del email de lifecycle: registra y redirige dentro de la app. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const run = url.searchParams.get('run') || '';
  const rawTo = url.searchParams.get('to') || '/updates';
  const to = rawTo.startsWith('/') && !rawTo.startsWith('//') ? rawTo : '/updates';

  if (run) {
    try {
      await db
        .update(lifecycleRuns)
        .set({ clickedAt: new Date() })
        .where(eq(lifecycleRuns.id, run));
    } catch {
      /* best-effort */
    }
  }
  return NextResponse.redirect(`https://app.rabbitty.me${to}`, 302);
}

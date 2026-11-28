import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { lifecycleRuns } from '@/db/schema';

export const runtime = 'nodejs';

const PIXEL = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00,
  0x00, 0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0x21, 0xf9, 0x04, 0x01, 0x00,
  0x00, 0x00, 0x00, 0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00,
  0x00, 0x02, 0x02, 0x44, 0x01, 0x00, 0x3b,
]);

/** Pixel de apertura del email de lifecycle. */
export async function GET(req: NextRequest) {
  const run = new URL(req.url).searchParams.get('run') || '';
  if (run) {
    try {
      await db
        .update(lifecycleRuns)
        .set({ openedAt: new Date() })
        .where(and(eq(lifecycleRuns.id, run), isNull(lifecycleRuns.openedAt)));
    } catch {
      /* el pixel nunca debe romper el correo */
    }
  }
  return new NextResponse(PIXEL, {
    status: 200,
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}

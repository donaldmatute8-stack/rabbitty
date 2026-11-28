import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db';
import { appReleases } from '@/db/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * ── Últimos releases de la app ──────────────────────────────────────────────
 *
 * GET /api/updates/releases
 * Devuelve la última versión publicada de Android y de iOS. La landing
 * /updates la usa para los botones de descarga/App Store sin recompilar.
 */
export async function GET() {
  try {
    const rows = await db
      .select()
      .from(appReleases)
      .where(eq(appReleases.status, 'PUBLISHED'))
      .orderBy(desc(appReleases.publishedAt))
      .limit(20);

    const android = rows.find((r) => r.platform === 'android') ?? null;
    const ios = rows.find((r) => r.platform === 'ios') ?? null;

    return NextResponse.json({
      success: true,
      android: android
        ? {
            version: android.version,
            build: android.build,
            notes: android.notes,
            fileSize: android.fileSize,
            publishedAt: android.publishedAt,
            downloadUrl: 'https://admin.rabbitty.me/api/releases/android/latest',
          }
        : null,
      ios: ios
        ? {
            version: ios.version,
            build: ios.build,
            notes: ios.notes,
            publishedAt: ios.publishedAt,
            appStoreUrl: ios.appStoreUrl,
            testflightUrl: ios.testflightUrl,
          }
        : {
            version: null,
            build: null,
            notes: null,
            publishedAt: null,
            appStoreUrl: 'https://apps.apple.com/mx/app/rabbitty/id6823055031',
            testflightUrl: null,
          },
    });
  } catch (error) {
    console.error('[UPDATES_RELEASES]', error);
    return NextResponse.json({ success: false, error: 'No se pudieron cargar los releases' }, { status: 500 });
  }
}

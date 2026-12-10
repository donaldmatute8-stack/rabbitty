import { NextResponse } from 'next/server';
import { cleanupExpiredSessions } from '@rabbitty/api/services/maintenance';

export const runtime = 'nodejs';

/** Limpieza diaria: sesiones expiradas. Auth: CRON_SECRET o RABBITTY_API_SECRET. */
function authorize(req: Request): boolean {
  const auth = (req.headers.get('authorization') || '').replace(/^Bearer /, '').trim();
  const cron = process.env.CRON_SECRET;
  const s2s = process.env.RABBITTY_API_SECRET;
  return Boolean(auth && ((cron && auth === cron) || (s2s && auth === s2s)));
}

async function run(req: Request) {
  if (!authorize(req)) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  try {
    const removed = await cleanupExpiredSessions(7);
    return NextResponse.json({ success: true, sessionsRemoved: removed });
  } catch (error) {
    console.error('[MAINTENANCE]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'Limpieza falló' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return run(req);
}
export async function POST(req: Request) {
  return run(req);
}

import { NextResponse } from 'next/server';
import { cleanupExpiredSessions } from '@rabbitty/api/services/maintenance';
import { checkBetaReadiness, getBetaOwner, markBetaNotified, wasBetaNotified } from '@rabbitty/api/services/betaReadiness';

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

    // Criterios de apertura: avisa UNA vez al fundador cuando se cumplan.
    let beta: { ready: boolean; notified: boolean } = { ready: false, notified: false };
    try {
      const readiness = await checkBetaReadiness();
      beta.ready = readiness.ready;
      if (readiness.ready && !(await wasBetaNotified(30))) {
        const owner = await getBetaOwner();
        if (owner.userId) {
          const { sendEcosystemNotification } = await import('@/lib/push/notify');
          await sendEcosystemNotification({
            userId: owner.userId,
            title: 'Criterios de apertura cumplidos',
            message: 'LITE ya cumple los criterios para abrir más allá de la beta.',
            type: 'SYSTEM',
            route: '/god',
            threadId: 'beta',
          }).catch(() => {});
        }
        if (owner.email) {
          const { sendEmail } = await import('@/lib/email');
          await sendEmail({
            to: owner.email,
            subject: 'Rabbitty · criterios para abrir más allá de la beta',
            html: `<p>Se cumplieron los criterios:</p><ul>${readiness.criteria
              .map((c) => `<li>${c.label}: ${c.current}/${c.target}</li>`)
              .join('')}</ul>`,
          }).catch(() => {});
        }
        await markBetaNotified({ userId: owner.userId, criteria: readiness.criteria });
        beta.notified = true;
      }
    } catch (betaError) {
      console.warn('[BETA_READINESS]', betaError);
    }

    return NextResponse.json({ success: true, sessionsRemoved: removed, beta });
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

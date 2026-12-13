import { NextResponse } from 'next/server';
import { cleanupExpiredSessions } from '@rabbitty/api/services/maintenance';
import { checkBetaReadiness, getBetaOwner, markBetaNotified, wasBetaNotified } from '@rabbitty/api/services/betaReadiness';
import { listIncompleteMarketplaceSetups } from '@rabbitty/api/services/marketplace';
import { uberEatsConfigured } from '@rabbitty/api/services/uberEats';
import { auditOrdersVsLedger } from '@rabbitty/api/services/bunzLedgerAudit';
import { getRestaurantDb, getCoreDb } from '@rabbitty/api/db';
import { auditEntries } from '@rabbitty/database-core/schema';

export const runtime = 'nodejs';

/** Limpieza diaria: sesiones expiradas. Auth: CRON_SECRET o RABBITTY_API_SECRET. */
function authorize(req: Request): boolean {
  const auth = (req.headers.get('authorization') || '').replace(/^Bearer /, '').trim();
  const cron = process.env.CRON_SECRET;
  const s2s = process.env.RABBITTY_API_SECRET;
  return Boolean(auth && ((cron && auth === cron) || (s2s && auth === s2s)));
}

/** Mes (AAAA-MM): dedupe de avisos sin tocar el esquema. */
function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function run(req: Request) {
  if (!authorize(req)) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  try {
    const removed = await cleanupExpiredSessions(7);

    // Criterios de apertura: avisa UNA vez al fundador cuando se cumplan.
    const beta: { ready: boolean; notified: boolean } = { ready: false, notified: false };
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

    /**
     * Recordatorio de registro de marketplace incompleto.
     * Solo toca negocios que YA empezaron (fila de conexión sin Store ID o en
     * PENDING): nadie más recibe avisos. Dedupe semanal por negocio.
     */
    const marketplace: { checked: number; reminded: number } = { checked: 0, reminded: 0 };
    try {
      const pending = await listIncompleteMarketplaceSetups();
      marketplace.checked = pending.length;
      if (pending.length > 0) {
        const bucket = monthKey(new Date());
        const platformReady = uberEatsConfigured();
        const { sendEcosystemNotification } = await import('@/lib/push/notify');

        for (const setup of pending) {
          const message = !setup.hasStore
            ? `${setup.branchName}: falta tu Store ID de Uber Eats para recibir pedidos.`
            : !platformReady
              ? `${setup.branchName}: tu tienda está guardada. Falta la aprobación de Uber con Rabbitty; no depende de ti.`
              : `${setup.branchName}: falta publicar tu menú para recibir pedidos de Uber Eats.`;

          await sendEcosystemNotification({
            userId: setup.ownerId,
            title: 'Termina de activar Uber Eats',
            message,
            type: 'AFFILIATE',
            route: '/business/marketplace',
            threadId: 'marketplace',
            dedupeKey: `marketplace_pending_${setup.businessId}_${bucket}`,
          }).catch(() => {});
          marketplace.reminded += 1;
        }
      }
    } catch (marketplaceError) {
      console.warn('[MARKETPLACE_NUDGE]', marketplaceError);
    }

    /**
     * D2.1: auditoría órdenes ↔ libro. Si una orden con Bunz no tiene asiento,
     * avisa al fundador una vez al día. No corrige ni pausa nada.
     */
    const ledger: { checked: number; mismatched: number } = { checked: 0, mismatched: 0 };
    try {
      const audit = await auditOrdersVsLedger(getRestaurantDb(), { windowDays: 7 });
      ledger.checked = audit.checked;
      ledger.mismatched = audit.gaps.length;
      if (audit.gaps.length > 0) {
        console.warn('[LEDGER_AUDIT]', JSON.stringify(audit.gaps.slice(0, 5)));
        const owner = await getBetaOwner();
        if (owner.userId) {
          const day = new Date().toISOString().slice(0, 10);
          const { sendEcosystemNotification } = await import('@/lib/push/notify');
          await sendEcosystemNotification({
            userId: owner.userId,
            title: 'Libro de Bunz: faltan asientos',
            message: `${audit.gaps.length} orden(es) con Bunz sin asiento que cuadre en los últimos 7 días.`,
            type: 'SYSTEM',
            route: '/god',
            threadId: 'ledger',
            dedupeKey: `ledger_gap_${day}`,
          }).catch(() => {});
        }
      }
    } catch (ledgerError) {
      console.warn('[LEDGER_AUDIT]', ledgerError);
    }

    // Marcador para que el monitor sepa que el mantenimiento corrió.
    try {
      await getCoreDb().insert(auditEntries).values({
        userId: null,
        action: 'MAINTENANCE_RUN',
        resource: 'cron',
        resourceId: 'maintenance',
        details: JSON.stringify({ sessionsRemoved: removed, beta, marketplace, ledger }),
      });
    } catch (markerError) {
      console.warn('[MAINTENANCE_MARKER]', markerError);
    }

    return NextResponse.json({ success: true, sessionsRemoved: removed, beta, marketplace, ledger });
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

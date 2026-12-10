import { NextResponse } from 'next/server';
import { markReminderSent, pendingReminders } from '@rabbitty/api/services/appointments';

export const runtime = 'nodejs';

/**
 * ── Recordatorios de citas ──────────────────────────────────────────────────
 *
 * Envía un push a las citas de las próximas 24 h que aún no lo recibieron y las
 * marca (idempotente). Auth: Bearer CRON_SECRET o RABBITTY_API_SECRET.
 */
function authorize(req: Request): boolean {
  const auth = (req.headers.get('authorization') || '').replace(/^Bearer /, '').trim();
  const cron = process.env.CRON_SECRET;
  const s2s = process.env.RABBITTY_API_SECRET;
  return Boolean(auth && ((cron && auth === cron) || (s2s && auth === s2s)));
}

async function run(req: Request) {
  if (!authorize(req)) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  try {
    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const rows = await pendingReminders({ from: now, to: in24h, limit: 100 });

    const { sendEcosystemNotification } = await import('@/lib/push/notify');
    const { sendEmail, wrapInRabbittyEmailLayout } = await import('@/lib/email');
    let sent = 0;
    for (const row of rows) {
      if (row.customerId) {
        try {
          await sendEcosystemNotification({
            userId: row.customerId,
            title: 'Tu cita es pronto',
            message: `${row.serviceName ?? 'Tu servicio'} · ${new Date(row.startsAt).toLocaleString('es-MX')}`,
            type: 'SYSTEM',
            route: '/',
            threadId: 'appointments',
          });
          sent += 1;
        } catch (error) {
          console.warn('[APPOINTMENT_REMINDER]', error);
        }
      }
      if (row.customerEmail) {
        try {
          const when = new Date(row.startsAt).toLocaleString('es-MX');
          await sendEmail({
            to: row.customerEmail,
            subject: 'Tu cita es pronto',
            html: wrapInRabbittyEmailLayout(
              'Tu cita es pronto',
              row.serviceName ?? 'Servicio',
              `<p>Hola ${row.customerName}, te esperamos el <strong>${when}</strong>.</p>
               <p>Si no puedes asistir, avisa al negocio para liberar el lugar.</p>`,
            ),
          });
        } catch (emailError) {
          console.warn('[APPOINTMENT_REMINDER_EMAIL]', emailError);
        }
      }
      await markReminderSent(row.id);
    }

    return NextResponse.json({ success: true, due: rows.length, sent });
  } catch (error) {
    console.error('[APPOINTMENT_REMINDERS]', error instanceof Error ? error.message : error);
    return NextResponse.json({ success: false, error: 'No se pudieron enviar los recordatorios.' }, { status: 500 });
  }
}

// Los crons del repo llaman con GET; se aceptan ambos.
export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}

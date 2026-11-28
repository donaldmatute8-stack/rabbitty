import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { randomBytes } from 'crypto';
import { db } from '@/db';
import { releaseSubscribers } from '@/db/schema';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { getClientIp } from '@/lib/otp';
import { sendEmail } from '@/lib/email';

export const runtime = 'nodejs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function token() {
  return randomBytes(24).toString('hex');
}

function confirmationHtml(confirmUrl: string, unsubscribeUrl: string) {
  return `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:#0A0314;padding:24px;color:#fff">
    <div style="max-width:560px;margin:0 auto;background:linear-gradient(180deg,#130725,#0A0314);border:1px solid rgba(244,63,94,.35);border-radius:24px;overflow:hidden">
      <div style="padding:26px 24px;border-bottom:1px solid rgba(255,255,255,.08);text-align:center">
        <p style="margin:0;font-size:11px;font-weight:900;letter-spacing:.25em;color:#F43F5E">RABBITTY</p>
        <h1 style="margin:8px 0 0;font-size:21px;color:#fff">Confirma tu correo</h1>
      </div>
      <div style="padding:26px 24px">
        <p style="font-size:14px;line-height:1.6;color:#CBD5E1;margin:0 0 14px">
          Recibirás un aviso cuando haya una nueva versión de la app, un APK nuevo o novedades importantes.
        </p>
        <a href="${confirmUrl}" style="display:block;text-align:center;background:#F43F5E;color:#fff;font-weight:800;font-size:13px;padding:13px 18px;border-radius:12px;text-decoration:none">Confirmar suscripción</a>
        <p style="font-size:11px;line-height:1.6;color:#94A3B8;margin:18px 0 0">
          Si no fuiste tú, ignora este correo. Para darte de baja: <a href="${unsubscribeUrl}" style="color:#FF8FB8">cancelar suscripción</a>.
        </p>
      </div>
    </div>
  </div>`;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ipLimit = await checkRateLimit(`updates_sub_ip:${ip}`, 10, 60);
    if (!ipLimit.allowed) {
      return NextResponse.json({ success: false, error: 'Demasiados intentos. Espera un momento.' }, { status: 429 });
    }

    const body = await req.json().catch(() => ({}));
    const email = String(body?.email ?? '').trim().toLowerCase().slice(0, 180);
    const locale = String(body?.locale ?? 'es').slice(0, 8);
    const source = String(body?.source ?? 'updates').slice(0, 40);

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ success: false, error: 'Escribe un correo válido.' }, { status: 400 });
    }

    const emailLimit = await checkRateLimit(`updates_sub_email:${email}`, 3, 600);
    if (!emailLimit.allowed) {
      return NextResponse.json({ success: false, error: 'Ya enviamos un correo a esa dirección. Revisa tu bandeja.' }, { status: 429 });
    }

    const caller = await getAuthenticatedUser(req).catch(() => null);
    const [existing] = await db
      .select()
      .from(releaseSubscribers)
      .where(eq(releaseSubscribers.email, email))
      .limit(1);

    if (existing?.status === 'CONFIRMED') {
      return NextResponse.json({ success: true, already: true, status: 'CONFIRMED' });
    }

    const confirmToken = token();
    const unsubscribeToken = existing?.unsubscribeToken || token();

    if (existing) {
      await db
        .update(releaseSubscribers)
        .set({
          status: 'PENDING',
          confirmToken,
          unsubscribeToken,
          locale,
          source,
          userId: caller?.id ?? existing.userId ?? null,
          unsubscribedAt: null,
        })
        .where(eq(releaseSubscribers.id, existing.id));
    } else {
      await db.insert(releaseSubscribers).values({
        email,
        locale,
        source,
        userId: caller?.id ?? null,
        status: 'PENDING',
        confirmToken,
        unsubscribeToken,
      });
    }

    const confirmLink = `https://app.rabbitty.me/api/updates/confirm?token=${encodeURIComponent(confirmToken)}`;
    const unsubscribeLink = `https://app.rabbitty.me/api/updates/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;

    const sent = await sendEmail({
      to: email,
      subject: 'Confirma tu correo · novedades de Rabbitty',
      html: confirmationHtml(confirmLink, unsubscribeLink),
    });

    if (!sent.ok) {
      return NextResponse.json(
        { success: false, error: 'No pudimos enviar el correo de confirmación. Intenta de nuevo.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ success: true, pending: true });
  } catch (error) {
    console.error('[UPDATES_SUBSCRIBE]', error);
    return NextResponse.json({ success: false, error: 'No pudimos registrar tu correo.' }, { status: 500 });
  }
}

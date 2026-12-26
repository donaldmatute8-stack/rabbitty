import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { verificationTokens, users } from '@/db/schema';
import { eq, or, sql } from 'drizzle-orm';
import crypto from 'crypto';
import { sendEmail, getOtpEmailTemplate } from '@/lib/email';
import { rateLimit, getClientIp, hashOtp } from '@/lib/otp';
import {
  isSmsConfiguredFor,
  isTelegramGatewayConfigured,
  sendSms,
  sendTelegramGatewayCode,
} from '@/lib/sms';
import { isWhatsAppOtpConfigured, isWhatsAppOtpReady, maskWhatsAppPhone, sendWhatsAppOtp } from '@/lib/whatsapp';

const EMAIL_RESEND_COOLDOWN_MS = 60 * 1000;
const IP_SEND_LIMIT = 20;
const IP_SEND_WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawInput = (body?.input || body?.email || '').trim();
    // Canal preferido por el usuario. `auto`:
    //  · teléfono → WhatsApp (si está configurado) → correo → Telegram → Gateway → SMS
    //  · correo   → correo → WhatsApp (si tiene teléfono) → Telegram → Gateway → SMS
    const requestedChannel = typeof body?.channel === 'string' ? body.channel : 'auto';
    const otpChannel: 'auto' | 'sms' | 'telegram' | 'email' | 'whatsapp' = [
      'auto',
      'sms',
      'telegram',
      'email',
      'whatsapp',
    ].includes(requestedChannel)
      ? (requestedChannel as 'auto' | 'sms' | 'telegram' | 'email' | 'whatsapp')
      : 'auto';

    if (!rawInput) {
      return NextResponse.json({ error: 'Por favor ingresa un correo o número celular válido.' }, { status: 400 });
    }

    // Demo de App Review: se excluye de TODOS los límites para que el revisor
    // pueda entrar siempre (antes el cooldown de 60 s y el límite por IP lo
    // bloqueaban y reportó "no puede iniciar sesión").
    const demoInput = rawInput.toLowerCase();
    const isTesterDemo = ['tester', 'tester@rabbitty.me', 'appreview', 'appreview@rabbitty.me'].includes(demoInput);

    if (!isTesterDemo) {
      const ipCheck = await rateLimit(`otp_send_ip:${getClientIp(req)}`, IP_SEND_LIMIT, IP_SEND_WINDOW_MS);
      if (!ipCheck.ok) {
        return NextResponse.json(
          { error: `Demasiadas solicitudes. Intenta de nuevo en ${ipCheck.retryAfterSec} segundos.` },
          { status: 429, headers: { 'Retry-After': String(ipCheck.retryAfterSec) } }
        );
      }
    }

    let email = '';
    let phone: string | null = null;
    let mode: 'email' | 'phone' = 'email';
    let telegramId: string | null = null;

    const isEmail = rawInput.includes('@');
    // Demo de App Review: tester@rabbitty.me + 123456 debe funcionar también en producción.
    // La cuenta es de pruebas (AFFILIATE, sin negocio ni saldo) y el código es fijo.
    // Demo de App Review: tester (admin/afiliado) y appreview (consumidor).
    if (isTesterDemo) {
      email = demoInput.includes('@') ? demoInput : `${demoInput}@rabbitty.me`;
      mode = 'email';
    } else if (isEmail) {
      email = rawInput.toLowerCase();
      mode = 'email';
      // El acceso por correo también puede preferir Telegram: buscamos el
      // telegramId (y el teléfono vinculado) de la cuenta para ese canal.
      const [matchedUser] = await db
        .select({ telegramId: users.telegramId, phoneNumber: users.phoneNumber })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .limit(1);
      if (matchedUser) {
        if (matchedUser.telegramId) telegramId = matchedUser.telegramId;
        if (matchedUser.phoneNumber) phone = matchedUser.phoneNumber;
      }
    } else {
      mode = 'phone';
      const digitsOnly = rawInput.replace(/\D/g, '');
      if (digitsOnly.length < 8) {
        return NextResponse.json({ error: 'El número celular debe tener al menos 8 dígitos.' }, { status: 400 });
      }

      phone = rawInput.startsWith('+') ? rawInput : `+${digitsOnly}`;

      // Buscar si el usuario existe por teléfono o los últimos 10 dígitos
      const last10 = digitsOnly.slice(-10);
      const [matchedUser] = await db
        .select({ id: users.id, email: users.email, phoneNumber: users.phoneNumber, telegramId: users.telegramId })
        .from(users)
        .where(
          sql`regexp_replace(COALESCE(${users.phoneNumber}, ''), '\\D', '', 'g') LIKE ${'%' + last10}`
        )
        .limit(1);

      if (matchedUser && matchedUser.email) {
        email = matchedUser.email;
      } else {
        email = `${digitsOnly}@phone.rabbitty.me`;
      }
      if (matchedUser?.telegramId) telegramId = matchedUser.telegramId;
    }

    if (!isTesterDemo) {
      const emailCheck = await rateLimit(`otp_send_target:${rawInput}`, 1, EMAIL_RESEND_COOLDOWN_MS);
      if (!emailCheck.ok) {
        return NextResponse.json(
          { error: `Ya se envió un código. Solicita uno nuevo en ${emailCheck.retryAfterSec} segundos.` },
          { status: 429, headers: { 'Retry-After': String(emailCheck.retryAfterSec) } }
        );
      }
    }

    // México aún no tiene SMS (SignalWire no entrega MX; TextBee pendiente).
    // Bloqueo explícito antes de generar/guardar un código.
    if (
      mode === 'phone' &&
      otpChannel === 'sms' &&
      phone?.startsWith('+52') &&
      !isSmsConfiguredFor(phone)
    ) {
      return NextResponse.json(
        {
          error: 'El SMS a México aún no está disponible. Usa Telegram o tu correo electrónico.',
          code: 'SMS_MX_UNAVAILABLE',
        },
        { status: 409 },
      );
    }

    const code = isTesterDemo ? '123456' : crypto.randomInt(100000, 1000000).toString();
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour for tester demo

    // Borrar tokens previos para email, rawInput o teléfono
    await db.delete(verificationTokens).where(
      or(
        eq(verificationTokens.identifier, email),
        eq(verificationTokens.identifier, rawInput),
        phone ? eq(verificationTokens.identifier, phone) : sql`false`
      )
    );

    // Guardar tokens con hash único por identifier+code para evitar colisión de PK en verificationTokens.token
    const tokenHashEmail = hashOtp(email, code);
    await db.insert(verificationTokens).values({
      identifier: email,
      token: tokenHashEmail,
      expires,
    });

    if (isTesterDemo) {
      return NextResponse.json({
        success: true,
        message: 'Código de acceso demo para revisión Apple generado.',
        channel: 'email',
        mode: 'email',
        otpCode: '123456',
      });
    }

    if (rawInput !== email) {
      try {
        const tokenHashRaw = hashOtp(rawInput, code);
        await db.insert(verificationTokens).values({
          identifier: rawInput,
          token: tokenHashRaw,
          expires,
        });
      } catch {}
    }

    if (phone && phone !== rawInput && phone !== email) {
      try {
        const tokenHashPhone = hashOtp(phone, code);
        await db.insert(verificationTokens).values({
          identifier: phone,
          token: tokenHashPhone,
          expires,
        });
      } catch {}
    }

    const maskTarget = rawInput.includes('@')
      ? rawInput.replace(/^(.)(.*)(@.*)$/, (_match: string, first: string, _middle: string, domain: string) => `${first}***${domain}`)
      : `***${rawInput.replace(/\D/g, '').slice(-4)}`;
    console.log(`[MINIAPP OTP GENERATED] Mode: ${mode} | Channel: ${otpChannel} | Target: ${maskTarget}`);

    const isGenericPhoneEmail = email.endsWith('@phone.rabbitty.me');
    const isDev = process.env.NODE_ENV === 'development';
    // @rabbitty.me tiene catch-all (ImprovMX): el código acabaría en el buzón del
    // fundador. No se manda ahí; se intenta Telegram/SMS y, si no hay, se explica.
    const isInternalEmail = /@rabbitty\.me$/i.test(email);
    const hasEmail = !isGenericPhoneEmail && !isInternalEmail && !isTesterDemo && Boolean(email);
    const hasTelegramBot = Boolean(telegramId && process.env.TELEGRAM_BOT_TOKEN);
    const hasSms = Boolean(phone && isSmsConfiguredFor(phone));
    const hasGateway = Boolean(phone && isTelegramGatewayConfigured());
    const hasWhatsApp = Boolean(phone && (await isWhatsAppOtpReady()));

    let delivered = false;
    let deliveryChannel: 'email' | 'telegram' | 'telegram_gateway' | 'sms' | 'whatsapp' | 'dev' = 'dev';
    let fallbackFrom: 'sms' | 'telegram' | null = null;

    const deliverWhatsApp = async (): Promise<boolean> => {
      if (!hasWhatsApp || !phone) return false;
      const result = await sendWhatsAppOtp({ to: phone, code });
      if (!result.ok) {
        console.error('[OTP SEND] WhatsApp dispatch failed:', result.error);
        return false;
      }
      deliveryChannel = 'whatsapp';
      return true;
    };

    const deliverEmail = async (): Promise<boolean> => {
      if (!hasEmail) return false;
      const emailResult = await sendEmail({
        to: email,
        subject: `🔑 ${code} es tu código de acceso Rabbitty`,
        html: getOtpEmailTemplate(code),
      });
      if (!emailResult.ok) {
        console.error('[OTP SEND] Email dispatch failed:', emailResult.error);
        return false;
      }
      deliveryChannel = 'email';
      return true;
    };

    const deliverTelegramBot = async (): Promise<boolean> => {
      if (!hasTelegramBot) return false;
      try {
        const botRes = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: telegramId,
            text: `🔑 Tu código de acceso Rabbitty es: ${code}\n\nExpira en 10 minutos. No lo compartas con nadie.`,
          }),
        });
        if (!botRes.ok) {
          console.error('[OTP SEND] Telegram dispatch failed:', botRes.status);
          return false;
        }
        deliveryChannel = 'telegram';
        return true;
      } catch (botErr) {
        console.error('[OTP SEND] Telegram dispatch error:', botErr);
        return false;
      }
    };

    const deliverSms = async (): Promise<boolean> => {
      if (!hasSms || !phone) return false;
      const result = await sendSms({
        to: phone,
        body: `Rabbitty: tu código es ${code}. Vence en 10 min. No lo compartas.`,
      });
      if (!result.ok) {
        console.error('[OTP SEND] SMS dispatch failed:', result.error);
        return false;
      }
      deliveryChannel = 'sms';
      return true;
    };

    const deliverTelegramGateway = async (): Promise<boolean> => {
      if (!hasGateway || !phone) return false;
      const result = await sendTelegramGatewayCode({ phone, code });
      if (!result.ok) {
        // `no_telegram` es normal (no se cobra); solo los errores reales se loguean.
        if (result.reason === 'error') {
          console.error('[OTP SEND] Telegram Gateway failed:', result.reason);
        }
        return false;
      }
      deliveryChannel = 'telegram_gateway';
      return true;
    };

    if (otpChannel === 'whatsapp') {
      delivered = await deliverWhatsApp();
    } else if (otpChannel === 'email') {
      delivered = await deliverEmail();
    } else if (otpChannel === 'sms') {
      delivered = await deliverSms();
      if (!delivered && hasEmail) {
        fallbackFrom = 'sms';
        delivered = await deliverEmail();
      }
    } else if (otpChannel === 'telegram') {
      delivered = await deliverTelegramBot();
      if (!delivered) delivered = await deliverTelegramGateway();
    } else {
      // auto: por teléfono preferimos WhatsApp (sin SMS directo); por correo
      // el correo manda. Después Telegram vinculado → Gateway → SMS.
      if (mode === 'phone') {
        delivered = await deliverWhatsApp();
        if (!delivered) delivered = await deliverEmail();
      } else {
        delivered = await deliverEmail();
        if (!delivered) delivered = await deliverWhatsApp();
      }
      if (!delivered) delivered = await deliverTelegramBot();
      if (!delivered) delivered = await deliverTelegramGateway();
      if (!delivered) delivered = await deliverSms();
    }

    if (isDev && !delivered) {
      delivered = true;
      deliveryChannel = 'dev';
    }

    if (!delivered) {
      // Sin canal de entrega: limpiar tokens para no dejar códigos huérfanos.
      await db.delete(verificationTokens).where(
        or(
          eq(verificationTokens.identifier, email),
          eq(verificationTokens.identifier, rawInput),
          phone ? eq(verificationTokens.identifier, phone) : sql`false`
        )
      );
      const telegramAvailable = hasTelegramBot || hasGateway;
      const mexicoNoSms = mode === 'phone' && Boolean(phone?.startsWith('+52')) && !hasSms;
      const internalEmailOnly =
        mode === 'email' && isInternalEmail && !telegramAvailable && !hasSms && !hasWhatsApp;
      const errorMessage = internalEmailOnly
        ? 'Esa cuenta usa un correo interno de Rabbitty (@rabbitty.me) y el código llegaría a otra persona. Pide que registren tu correo real.'
        : otpChannel === 'whatsapp'
          ? !isWhatsAppOtpConfigured() || !phone
            ? 'WhatsApp aún no está disponible para tu cuenta o número. Usa correo, Telegram o SMS.'
            : !hasWhatsApp
              ? 'El acceso por WhatsApp está en revisión con Meta. Mientras tanto usa correo, Telegram o SMS.'
              : 'No pudimos entregar el código por WhatsApp. Verifica que ese número tenga WhatsApp o usa otro canal.'
        : otpChannel === 'telegram'
          ? telegramAvailable
            ? mode === 'email'
              ? 'No pudimos entregar el código por Telegram. Puede que tu cuenta no lo tenga vinculado; usa tu correo o elige Automático.'
              : 'No pudimos entregar el código por Telegram. Puede que ese número no lo tenga vinculado; elige SMS o correo.'
            : mode === 'email'
              ? 'Ese correo no tiene Telegram vinculado. Usa tu correo o elige Automático.'
              : 'Ese número no tiene Telegram vinculado. Elige SMS o correo.'
          : otpChannel === 'email'
            ? mode === 'email' && isInternalEmail
              ? 'Esa cuenta usa un correo interno de Rabbitty (@rabbitty.me) y el código no puede enviarse ahí. Usa Telegram o pide que registren tu correo real.'
              : 'Esa cuenta no tiene un correo disponible para recibir el código. Usa Telegram o SMS.'
            : otpChannel === 'sms'
              ? mexicoNoSms
                ? 'El SMS a México aún no está disponible. Usa Telegram o tu correo electrónico.'
                : !hasSms
                  ? 'El envío por SMS aún no está configurado. Usa correo o Telegram.'
                  : 'No pudimos entregar el código por SMS. Intenta con otro canal.'
              : mode === 'email'
                ? 'No pudimos entregar el código a tu correo. Intenta con otro canal.'
                : mexicoNoSms
                  ? 'El SMS a México aún no está disponible. Usa Telegram o tu correo electrónico.'
                  : (hasSms || hasEmail || telegramAvailable)
                    ? 'No pudimos entregar el código por el canal elegido. Intenta con otro.'
                    : 'No podemos enviar el código a ese número todavía. Inicia sesión con tu correo electrónico o vincúlalo desde Telegram.';
      return NextResponse.json({ error: errorMessage }, { status: 502 });
    }

    const maskedEmail = email.replace(/^(.)(.*)(@.*)$/, (_match: string, first: string, _middle: string, domain: string) => `${first}***${domain}`);
    // El narrowing no ve las asignaciones dentro de los helpers async.
    const finalChannel = deliveryChannel as
      | 'email'
      | 'telegram'
      | 'telegram_gateway'
      | 'sms'
      | 'whatsapp'
      | 'dev';
    const channelLabel =
      finalChannel === 'whatsapp'
        ? `tu WhatsApp (${maskWhatsAppPhone(phone || '')})`
        : finalChannel === 'telegram'
        ? 'tu Telegram vinculado'
        : finalChannel === 'telegram_gateway'
          ? 'tu Telegram'
          : finalChannel === 'sms'
            ? `tu celular ${phone}`
            : finalChannel === 'email'
              ? mode === 'phone'
                ? `tu correo vinculado (${maskedEmail})`
                : `tu correo (${maskedEmail})`
              : 'el modo de prueba';

    return NextResponse.json({
      success: true,
      mode,
      target: rawInput,
      resolvedEmail: maskedEmail,
      channel: finalChannel,
      fallbackFrom: fallbackFrom ?? undefined,
      otpCode: isDev ? code : undefined,
      message: `Enviamos un código de 6 dígitos a ${channelLabel}.${fallbackFrom ? ` No se pudo entregar por ${fallbackFrom.toUpperCase()}.` : ''}`,
    });
  } catch (error) {
    console.error('[OTP SEND ERROR]', error);
    return NextResponse.json({ error: 'Error al enviar código de verificación' }, { status: 500 });
  }
}
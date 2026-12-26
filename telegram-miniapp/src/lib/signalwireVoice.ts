import 'server-only';
import crypto from 'node:crypto';
import { isWhatsAppConfigured, maskWhatsAppPhone, whatsAppApiVersion } from './whatsapp';

/**
 * ── Llamada de verificación de Meta (voz) vía SignalWire ─────────────────────
 *
 * Meta verifica la propiedad del número de WhatsApp con una llamada que lee
 * "Verification code is <6 dígitos>" (repetido 3 veces). SignalWire contesta
 * con un <Gather input="speech dtmf"> y manda el texto reconocido a nuestro
 * webhook; aquí extraemos el código, lo verificamos contra Meta si hay token
 * y avisamos a los admins por Telegram.
 *
 * Variables de entorno:
 *   SIGNALWIRE_SIGNING_KEY             Signing Key del Dashboard de SignalWire
 *                                      (recomendado; valida X-SignalWire-Sha256-Signature)
 *   WHATSAPP_VOICE_WEBHOOK_SECRET      Alternativa: ?secret=... en la URL del webhook
 *   WHATSAPP_VERIFY_CALL_LANGUAGE      Idioma del <Gather> (default en-US)
 *   WHATSAPP_ADMIN_TELEGRAM_IDS        Override de ADMIN_TELEGRAM_IDS para el aviso
 */

const WORD_DIGITS: Record<string, string> = {
  zero: '0',
  oh: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  cero: '0',
  uno: '1',
  dos: '2',
  tres: '3',
  cuatro: '4',
  cinco: '5',
  seis: '6',
  siete: '7',
  ocho: '8',
  nueve: '9',
};

export function isSignalWireVoiceConfigured(): boolean {
  return Boolean(process.env.SIGNALWIRE_SIGNING_KEY || process.env.WHATSAPP_VOICE_WEBHOOK_SECRET);
}

export function publicAppUrl(): string {
  return (
    process.env.RABBITTY_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://app.rabbitty.me'
  ).replace(/\/+$/, '');
}

function timingSafeEqualString(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function hmacHex(algorithm: 'sha256' | 'sha1', key: string, payload: string): string {
  return crypto.createHmac(algorithm, key).update(payload, 'utf8').digest('hex');
}

/**
 * SignalWire firma URL completa + cuerpo crudo:
 *   sha256 = hex(HMAC_SHA256(signingKey, url + rawBody))
 *   sha1   = hex(HMAC_SHA1(signingKey, url + rawBody))
 * Si no hay Signing Key, acepta el secreto compartido en ?secret=.
 */
export function verifySignalWireVoiceRequest(req: Request, url: URL, rawBody: string): boolean {
  const signingKey = process.env.SIGNALWIRE_SIGNING_KEY;
  if (signingKey) {
    const signed = `${url.toString()}${rawBody}`;
    const sha256 = req.headers.get('x-signalwire-sha256-signature');
    if (sha256) {
      const expected = hmacHex('sha256', signingKey, signed);
      return /^[0-9a-f]{64}$/i.test(sha256) && timingSafeEqualString(sha256.toLowerCase(), expected);
    }
    const sha1 =
      req.headers.get('x-signalwire-signature') || req.headers.get('x-twilio-signature');
    if (sha1) {
      const expected = hmacHex('sha1', signingKey, signed);
      return /^[0-9a-f]{40}$/i.test(sha1) && timingSafeEqualString(sha1.toLowerCase(), expected);
    }
    return false;
  }

  const secret = process.env.WHATSAPP_VOICE_WEBHOOK_SECRET;
  if (!secret) return false;
  const provided = url.searchParams.get('secret') || req.headers.get('x-whatsapp-voice-secret') || '';
  return Boolean(provided) && timingSafeEqualString(provided, secret);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** cXML de entrada: escucha desde que contesta (sin <Say> antes, para no pisar a Meta). */
export function buildVoiceGatherXml(actionUrl: string): string {
  const lang = (process.env.WHATSAPP_VERIFY_CALL_LANGUAGE || 'en-US').trim();
  const hints = [
    'verification code is',
    'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'zero',
    'codigo de verificacion',
    'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'cero',
  ].join(', ');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech dtmf" language="${escapeXml(lang)}" timeout="20" speechTimeout="auto" action="${escapeXml(actionUrl)}" method="POST" hints="${escapeXml(hints)}"></Gather>
  <Say language="${escapeXml(lang)}">No verification code received.</Say>
  <Hangup/>
</Response>`;
}

/**
 * cXML robusto para la llamada de Meta: graba la llamada completa y pide
 * transcripción. El <Gather input="speech"> no disparó el callback con la voz
 * sintética de Meta; <Record> + transcribeCallback sí entrega TranscriptionText.
 */
export function buildVoiceRecordXml(transcribeCallbackUrl: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Record transcribe="true" transcribeCallback="${escapeXml(transcribeCallbackUrl)}" playBeep="false" maxLength="45" timeout="10" finishOnKey="#" trim="trim-silence" />
  <Say language="es-MX">No recibí la grabación.</Say>
  <Hangup/>
</Response>`;
}

export function buildVoiceResultXml(received: boolean): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say language="es-MX">${received ? 'Código recibido. Gracias.' : 'No pude leer el código. Hasta luego.'}</Say>
  <Hangup/>
</Response>`;
}

/**
 * Extrae el código de 6 dígitos de SpeechResult/Digits. Meta repite el código
 * tres veces; tomamos la primera secuencia de 6 dígitos (palabras EN/ES o DTMF).
 */
export function extractVerificationCode(input: {
  speech?: string | null;
  digits?: string | null;
}): string | null {
  const dtmf = String(input.digits || '').replace(/\D/g, '');
  if (dtmf.length >= 6) return dtmf.slice(0, 6);

  const normalized = String(input.speech || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!normalized) return null;

  const tokens = normalized.replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/);
  let digits = '';
  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      digits += token;
    } else if (WORD_DIGITS[token]) {
      digits += WORD_DIGITS[token];
    }
    if (digits.length >= 6) break;
  }
  return digits.length >= 6 ? digits.slice(0, 6) : null;
}

/** Verifica el número contra Meta Graph API si hay token + phone number ID. */
export async function verifyMetaPhoneCode(code: string): Promise<{
  ok: boolean;
  skipped?: boolean;
  error?: string;
}> {
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'invalid_code' };
  if (!isWhatsAppConfigured()) {
    return { ok: false, skipped: true, error: 'whatsapp_not_configured' };
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN as string;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID as string;
  const url = `https://graph.facebook.com/${whatsAppApiVersion()}/${encodeURIComponent(phoneNumberId)}/verify_code?code=${encodeURIComponent(code)}`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json().catch(() => null)) as
      | { success?: boolean; error?: { message?: string; code?: number } }
      | null;
    if (!res.ok || !data?.success) {
      return { ok: false, error: data?.error?.message || `meta_${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'meta_exception' };
  }
}

async function notifyAdminsTelegram(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const ids = (process.env.WHATSAPP_ADMIN_TELEGRAM_IDS || process.env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (!token || ids.length === 0) {
    console.warn('[WhatsApp voice] sin ADMIN_TELEGRAM_IDS/TELEGRAM_BOT_TOKEN para avisar el código');
    return;
  }
  await Promise.all(
    ids.map(async (chatId) => {
      try {
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
        });
      } catch (err) {
        console.warn('[WhatsApp voice] Telegram notify failed:', err instanceof Error ? err.message : err);
      }
    }),
  );
}

/** Se ejecuta después de contestar la llamada: auto-verify + aviso a admins. */
export async function handleCapturedVerificationCode(opts: {
  code: string | null;
  from?: string | null;
  to?: string | null;
  callSid?: string | null;
}): Promise<void> {
  const target = maskWhatsAppPhone(opts.to || '');
  if (!opts.code) {
    await notifyAdminsTelegram(
      `⚠️ Llamada de verificación de WhatsApp recibida (${target}) pero no pude leer el código. Reintenta la llamada desde Meta.`,
    );
    return;
  }

  const verified = await verifyMetaPhoneCode(opts.code);
  if (verified.ok) {
    await notifyAdminsTelegram(
      `✅ Número de WhatsApp verificado con Meta (${target}). Código usado: ${opts.code}`,
    );
    return;
  }
  if (verified.skipped) {
    await notifyAdminsTelegram(
      `📞 Código de verificación de WhatsApp para ${target}: ${opts.code}. Ingrésalo en Meta (auto-verify sin configurar).`,
    );
    return;
  }
  await notifyAdminsTelegram(
    `⚠️ Código de verificación de WhatsApp para ${target}: ${opts.code}. Meta rechazó auto-verify (${verified.error || 'error'}); ingrésalo manualmente.`,
  );
}

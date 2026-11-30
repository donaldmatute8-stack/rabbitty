import 'server-only';

/**
 * ── Entrega de SMS (SignalWire) y códigos por Telegram Gateway ──────────────
 *
 * Fuente única para OTP de login y 2FA. SignalWire ya está integrado en la
 * cuenta (HERMES lo usa) con la API LaML compatible con Twilio:
 *   SIGNALWIRE_PROJECT_ID · SIGNALWIRE_API_TOKEN · SIGNALWIRE_SPACE_URL
 *   SIGNALWIRE_FROM_NUMBER  (2FA)
 *   SIGNALWIRE_OTP_FROM_NUMBER (opcional: número dedicado a OTP de login)
 *
 * Telegram Gateway es opcional y se activa con TELEGRAM_GATEWAY_TOKEN:
 *   https://core.telegram.org/gateway — $0.01 por código entregado, solo si el
 *   número tiene Telegram. Se usa como alternativa visible al SMS para ahorrar
 *   costo; si el número no tiene Telegram, no se cobra y se cae a SMS.
 */

function signalWireBaseConfigured(): boolean {
  return Boolean(
    process.env.SIGNALWIRE_PROJECT_ID &&
      process.env.SIGNALWIRE_API_TOKEN &&
      process.env.SIGNALWIRE_SPACE_URL,
  );
}

/** 2FA: exige el número base. */
export function isSignalWireConfigured(): boolean {
  return signalWireBaseConfigured() && Boolean(process.env.SIGNALWIRE_FROM_NUMBER);
}

/** OTP de login: usa el número dedicado si existe; si no, el de 2FA. */
export function signalWireOtpFrom(): string | null {
  return process.env.SIGNALWIRE_OTP_FROM_NUMBER || process.env.SIGNALWIRE_FROM_NUMBER || null;
}

export function isOtpSmsConfigured(): boolean {
  return signalWireBaseConfigured() && Boolean(signalWireOtpFrom());
}

export function isTelegramGatewayConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_GATEWAY_TOKEN);
}

/** TextBee: gateway SMS open source con un Android + SIM (México). */
export function isTextbeeConfigured(): boolean {
  return Boolean(process.env.TEXTBEE_API_KEY);
}

export type SmsProvider = 'textbee' | 'signalwire';

/**
 * Elige el proveedor por destino:
 * - México (+52): TextBee (SignalWire NO envía a MX; soporte lo confirmó).
 * - EE. UU./Canadá (+1): SignalWire primero; TextBee como respaldo.
 * - Resto: TextBee; si no, SignalWire.
 */
export function smsProviderFor(phone: string): SmsProvider | null {
  if (!phone) return null;
  if (phone.startsWith('+52')) return isTextbeeConfigured() ? 'textbee' : null;
  if (phone.startsWith('+1')) {
    if (isSignalWireConfigured()) return 'signalwire';
    return isTextbeeConfigured() ? 'textbee' : null;
  }
  if (isTextbeeConfigured()) return 'textbee';
  return isSignalWireConfigured() ? 'signalwire' : null;
}

export function isSmsConfiguredFor(phone: string): boolean {
  return smsProviderFor(phone) !== null;
}

async function sendTextbeeSms(opts: {
  to: string;
  body: string;
}): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.TEXTBEE_API_KEY;
  if (!key) return { ok: false, error: 'textbee_not_configured' };
  const base = (process.env.TEXTBEE_BASE_URL || 'https://api.textbee.dev/api/v1').replace(/\/+$/, '');
  const deviceId = process.env.TEXTBEE_DEVICE_ID;

  try {
    const res = await fetch(`${base}/gateway/send-sms`, {
      method: 'POST',
      headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipients: [opts.to],
        message: opts.body,
        ...(deviceId ? { deviceId } : {}),
      }),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 200);
      console.error('[SMS] TextBee error', res.status, maskPhone(opts.to), detail);
      return { ok: false, error: `textbee_${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error('[SMS] TextBee exception', maskPhone(opts.to), err);
    return { ok: false, error: 'textbee_exception' };
  }
}

/** Envía por el proveedor correcto según el país del destinatario. */
export async function sendSms(opts: {
  to: string;
  body: string;
  from?: string | null;
}): Promise<{ ok: boolean; error?: string; provider?: SmsProvider }> {
  const provider = smsProviderFor(opts.to);
  if (!provider) return { ok: false, error: 'sms_not_configured' };
  if (provider === 'textbee') {
    return { ...(await sendTextbeeSms(opts)), provider };
  }
  return { ...(await sendSignalWireSms(opts)), provider };
}

function maskPhone(phone: string): string {
  const tail = phone.replace(/\D/g, '').slice(-4);
  return `***${tail}`;
}

export async function sendSignalWireSms(opts: {
  to: string;
  body: string;
  from?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const project = process.env.SIGNALWIRE_PROJECT_ID;
  const token = process.env.SIGNALWIRE_API_TOKEN;
  const space = process.env.SIGNALWIRE_SPACE_URL?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const from = opts.from || process.env.SIGNALWIRE_FROM_NUMBER;

  if (!project || !token || !space || !from) {
    return { ok: false, error: 'signalwire_not_configured' };
  }

  try {
    const form = new URLSearchParams({ To: opts.to, From: from, Body: opts.body });
    const res = await fetch(
      `https://${space}/api/laml/2010-04-01/Accounts/${project}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${project}:${token}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form,
      },
    );

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 200);
      console.error('[SMS] SignalWire error', res.status, maskPhone(opts.to), detail);
      return { ok: false, error: `signalwire_${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error('[SMS] SignalWire exception', maskPhone(opts.to), err);
    return { ok: false, error: 'signalwire_exception' };
  }
}

/**
 * Código por Telegram Gateway (solo si el número tiene Telegram).
 * `checkSendAbility` no cobra cuando el número no puede recibir; con
 * `request_id` el envío posterior es gratuito.
 */
export async function sendTelegramGatewayCode(opts: {
  phone: string;
  code: string;
  ttlSeconds?: number;
}): Promise<{ ok: boolean; reason?: 'not_configured' | 'no_telegram' | 'error' }> {
  const token = process.env.TELEGRAM_GATEWAY_TOKEN;
  if (!token) return { ok: false, reason: 'not_configured' };

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  try {
    const checkRes = await fetch('https://gatewayapi.telegram.org/checkSendAbility', {
      method: 'POST',
      headers,
      body: JSON.stringify({ phone_number: opts.phone }),
    });
    const check = (await checkRes.json().catch(() => null)) as
      | { ok?: boolean; result?: { request_id?: string } }
      | null;

    if (!checkRes.ok || !check?.ok || !check.result?.request_id) {
      return { ok: false, reason: 'no_telegram' };
    }

    const sendRes = await fetch('https://gatewayapi.telegram.org/sendVerificationMessage', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        phone_number: opts.phone,
        code: opts.code,
        request_id: check.result.request_id,
        ttl: opts.ttlSeconds ?? 600,
      }),
    });
    const sent = (await sendRes.json().catch(() => null)) as { ok?: boolean } | null;

    if (!sendRes.ok || !sent?.ok) {
      console.error('[SMS] Telegram Gateway error', sendRes.status, maskPhone(opts.phone));
      return { ok: false, reason: 'error' };
    }
    return { ok: true };
  } catch (err) {
    console.error('[SMS] Telegram Gateway exception', maskPhone(opts.phone), err);
    return { ok: false, reason: 'error' };
  }
}

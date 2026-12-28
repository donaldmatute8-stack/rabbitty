import 'server-only';
import crypto from 'node:crypto';

/**
 * ── WhatsApp Cloud API (Meta) ────────────────────────────────────────────────
 *
 * Fuente única para:
 *  · enviar mensajes de texto (respuestas de Bunzy / avisos)
 *  · enviar OTP de login con plantilla de autenticación aprobada
 *  · validar el webhook de Meta (X-Hub-Signature-256 y verify token)
 *
 * Variables de entorno (solo servidor):
 *   WHATSAPP_ACCESS_TOKEN        System user token con whatsapp_business_messaging
 *   WHATSAPP_PHONE_NUMBER_ID     ID del número de SignalWire en Meta
 *   WHATSAPP_APP_SECRET          App Secret de Meta (firma del webhook)
 *   WHATSAPP_VERIFY_TOKEN        Token que tú defines al crear el webhook
 *   WHATSAPP_API_VERSION         Default v23.0 (se puede subir sin redeploy de código)
 *   WHATSAPP_OTP_TEMPLATE_NAME   Plantilla AUTHENTICATION aprobada (copy code)
 *   WHATSAPP_OTP_TEMPLATE_LANG   Default es_MX
 *   WHATSAPP_OTP_TEMPLATE_BUTTON '0' solo si la plantilla no trae botón de copiar
 */

const GRAPH_BASE = 'https://graph.facebook.com';

export function whatsAppApiVersion(): string {
  const raw = (process.env.WHATSAPP_API_VERSION || 'v23.0').trim();
  return raw.startsWith('v') ? raw : `v${raw}`;
}

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export function isWhatsAppOtpConfigured(): boolean {
  return isWhatsAppConfigured() && Boolean(process.env.WHATSAPP_OTP_TEMPLATE_NAME);
}

let otpReadyCache: { value: boolean; at: number } | null = null;

/**
 * La plantilla OTP debe estar APPROVED en Meta, no solo creada (PENDING falla al
 * enviar). Cache 5 min para no golpear Graph API en cada login.
 */
export async function isWhatsAppOtpReady(): Promise<boolean> {
  if (!isWhatsAppOtpConfigured()) return false;
  const token = process.env.WHATSAPP_ACCESS_TOKEN as string;
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  const name = (process.env.WHATSAPP_OTP_TEMPLATE_NAME || '').trim();
  if (!waba || !token) return true;
  if (otpReadyCache && Date.now() - otpReadyCache.at < 5 * 60 * 1000) return otpReadyCache.value;
  try {
    const url = `${GRAPH_BASE}/${whatsAppApiVersion()}/${encodeURIComponent(waba)}/message_templates?name=${encodeURIComponent(name)}&fields=name,status&access_token=${encodeURIComponent(token)}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return true;
    const data = (await res.json().catch(() => null)) as
      | { data?: Array<{ name?: string; status?: string }> }
      | null;
    const approved = Boolean(data?.data?.some((t) => t.status === 'APPROVED'));
    otpReadyCache = { value: approved, at: Date.now() };
    return approved;
  } catch {
    return true;
  }
}

export function isWhatsAppWebhookConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_VERIFY_TOKEN && process.env.WHATSAPP_APP_SECRET);
}

export function normalizeWhatsAppPhone(phone: string): string {
  return String(phone || '').replace(/\D/g, '');
}

export function maskWhatsAppPhone(phone: string): string {
  const tail = normalizeWhatsAppPhone(phone).slice(-4);
  return tail ? `••••${tail}` : '••••';
}

function timingSafeEqualString(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/** Meta firma el cuerpo crudo: X-Hub-Signature-256: sha256=<hex>. */
export function verifyMetaWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET || '';
  const header = signatureHeader || '';
  if (!secret || !header.startsWith('sha256=')) return false;
  const provided = header.slice('sha256='.length).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(provided)) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return timingSafeEqualString(provided, expected);
}

/** GET del webhook: hub.mode=subscribe + hub.verify_token === WHATSAPP_VERIFY_TOKEN. */
export function verifyMetaVerifyToken(token: string | null): boolean {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || '';
  if (!expected || !token) return false;
  return timingSafeEqualString(token, expected);
}

/** WhatsApp usa *negrita* simple; Bunzy escribe markdown **negrita** y encabezados. */
export function formatWhatsAppText(text: string): string {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    // Etiquetas internas de la app no van crudas a WhatsApp: convertimos la
    // acción de comercio en un enlace útil a la ficha del negocio.
    .replace(
      /\[COMERCIO_ACTION\s+id="([^"]+)"(?:\s+name="([^"]*)")?\]/g,
      (_m, id: string) => `\n\n👉 Ver ficha en Rabbitty: https://app.rabbitty.me/affiliate/${id}`,
    )
    .replace(/\[[A-Z][A-Z0-9_]{2,}(?:\s+[^\]]*)?\]/g, '')
    .replace(/[ \t]*👇[ \t]*(?=\n|$)/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '*$1*')
    .replace(/__(.+?)__/g, '_$1_')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1: $2')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export type WhatsAppSendResult = {
  ok: boolean;
  status?: number;
  error?: string;
  messageId?: string;
};

async function graphSend(
  payload: Record<string, unknown>,
  phoneNumberIdOverride?: string | null,
): Promise<WhatsAppSendResult> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = phoneNumberIdOverride || process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    return { ok: false, error: 'whatsapp_not_configured' };
  }

  const url = `${GRAPH_BASE}/${whatsAppApiVersion()}/${encodeURIComponent(phoneNumberId)}/messages`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as
      | { messages?: Array<{ id?: string }>; error?: { message?: string; code?: number } }
      | null;
    if (!res.ok) {
      console.error(
        '[WhatsApp] Graph error',
        res.status,
        data?.error?.code ?? '',
        data?.error?.message?.slice(0, 200) ?? '',
      );
      return { ok: false, status: res.status, error: data?.error?.message || `whatsapp_${res.status}` };
    }
    return { ok: true, status: res.status, messageId: data?.messages?.[0]?.id };
  } catch (err) {
    console.error('[WhatsApp] Graph exception', err instanceof Error ? err.message : err);
    return { ok: false, error: 'whatsapp_exception' };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendWhatsAppText(opts: {
  to: string;
  body: string;
  /** Para responder desde el mismo número que recibió el webhook. */
  phoneNumberId?: string | null;
}): Promise<WhatsAppSendResult> {
  const to = normalizeWhatsAppPhone(opts.to);
  const body = formatWhatsAppText(opts.body).trim();
  if (!to || !body) return { ok: false, error: 'invalid_whatsapp_message' };
  if (!isWhatsAppConfigured()) return { ok: false, error: 'whatsapp_not_configured' };

  return graphSend(
    {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'text',
      text: { preview_url: false, body: body.slice(0, 4096) },
    },
    opts.phoneNumberId,
  );
}

/**
 * OTP por WhatsApp: requiere una plantilla de categoría AUTHENTICATION aprobada.
 * El código va dos veces (body + botón copy_code, que Meta expone como sub_type url).
 */
/** Envía cualquier plantilla aprobada (UTILITY / MARKETING) con parámetros de body. */
export async function sendWhatsAppTemplate(opts: {
  to: string;
  name: string;
  language?: string;
  bodyParams?: string[];
  headerParams?: string[];
  buttonUrlSuffix?: string;
  buttonIndex?: string;
  phoneNumberId?: string | null;
}): Promise<WhatsAppSendResult> {
  const to = normalizeWhatsAppPhone(opts.to);
  const name = (opts.name || '').trim();
  if (!to || !name) return { ok: false, error: 'invalid_whatsapp_template' };
  if (!isWhatsAppConfigured()) return { ok: false, error: 'whatsapp_not_configured' };

  const components: Array<Record<string, unknown>> = [];
  if (opts.headerParams?.length) {
    components.push({
      type: 'header',
      parameters: opts.headerParams.map((text) => ({ type: 'text', text })),
    });
  }
  if (opts.bodyParams?.length) {
    components.push({
      type: 'body',
      parameters: opts.bodyParams.map((text) => ({ type: 'text', text })),
    });
  }
  if (opts.buttonUrlSuffix !== undefined) {
    components.push({
      type: 'button',
      sub_type: 'url',
      index: opts.buttonIndex || '0',
      parameters: [{ type: 'text', text: opts.buttonUrlSuffix }],
    });
  }

  return graphSend(
    {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name,
        language: {
          code: (opts.language || process.env.WHATSAPP_OTP_TEMPLATE_LANG || 'es_MX').trim(),
        },
        ...(components.length > 0 ? { components } : {}),
      },
    },
    opts.phoneNumberId,
  );
}

export async function sendWhatsAppOtp(opts: {
  to: string;
  code: string;
}): Promise<WhatsAppSendResult> {
  const to = normalizeWhatsAppPhone(opts.to);
  const name = (process.env.WHATSAPP_OTP_TEMPLATE_NAME || '').trim();
  if (!isWhatsAppConfigured() || !name) return { ok: false, error: 'whatsapp_otp_not_configured' };
  if (!to || !/^\d{6}$/.test(opts.code)) return { ok: false, error: 'invalid_whatsapp_otp' };

  const components: Array<Record<string, unknown>> = [
    { type: 'body', parameters: [{ type: 'text', text: opts.code }] },
  ];
  if (process.env.WHATSAPP_OTP_TEMPLATE_BUTTON !== '0') {
    components.push({
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: opts.code }],
    });
  }

  return graphSend({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name,
      language: { code: (process.env.WHATSAPP_OTP_TEMPLATE_LANG || 'es_MX').trim() },
      components,
    },
  });
}

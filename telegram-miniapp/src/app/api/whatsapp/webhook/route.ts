import { after, NextRequest, NextResponse } from 'next/server';
import { and, eq, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { conversations, messages, users } from '@/db/schema';
import { generateBunzyGuestReply, generateBunzyReply } from '@/lib/bunzy';
import {
  isWhatsAppWebhookConfigured,
  normalizeWhatsAppPhone,
  sendWhatsAppText,
  verifyMetaVerifyToken,
  verifyMetaWebhookSignature,
} from '@/lib/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * ── WhatsApp Cloud API · webhook de Meta ─────────────────────────────────────
 *
 * GET  → verificación de suscripción (hub.challenge).
 * POST → entrante de WhatsApp; firma X-Hub-Signature-256 contra el cuerpo crudo.
 *
 * Identidad: el `from` de Meta es el número WhatsApp del usuario; se resuelve
 * contra `users.phoneNumber` (últimos 10 dígitos, misma regla que OTP). Si no
 * hay cuenta vinculada, Bunzy pide registrarse; nunca crea cuentas desde aquí.
 *
 * El mensaje se persiste en el MISMO hilo `bot` del chat interno y se responde
 * con `generateBunzyReply`; así el historial se comparte entre app y WhatsApp.
 */

type WhatsAppMessage = {
  from?: string;
  id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: {
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  location?: { latitude?: number; longitude?: number };
};

type WhatsAppChangeValue = {
  messaging_product?: string;
  metadata?: { display_phone_number?: string; phone_number_id?: string };
  messages?: WhatsAppMessage[];
};

type WhatsAppWebhookPayload = {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{ field?: string; value?: WhatsAppChangeValue }>;
  }>;
};

const NON_TEXT_REPLY =
  '🐰 Por ahora solo puedo leer mensajes de texto o ubicación. Escríbeme qué necesitas y con gusto te ayudo.';

export async function GET(req: NextRequest) {
  if (!isWhatsAppWebhookConfigured()) {
    return NextResponse.json({ error: 'WhatsApp webhook no configurado' }, { status: 503 });
  }
  const params = req.nextUrl.searchParams;
  const mode = params.get('hub.mode');
  const token = params.get('hub.verify_token');
  const challenge = params.get('hub.challenge') || '';
  if (mode === 'subscribe' && verifyMetaVerifyToken(token)) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
  return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
}

export async function POST(req: NextRequest) {
  if (!isWhatsAppWebhookConfigured()) {
    return NextResponse.json({ error: 'WhatsApp webhook no configurado' }, { status: 503 });
  }
  const rawBody = await req.text();
  if (!verifyMetaWebhookSignature(rawBody, req.headers.get('x-hub-signature-256'))) {
    return NextResponse.json({ error: 'Firma inválida' }, { status: 401 });
  }

  let payload: WhatsAppWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as WhatsAppWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  // Responder 200 rápido a Meta; el LLM/DB corre después en la misma función.
  after(async () => {
    try {
      await processWhatsAppWebhook(payload);
    } catch (err) {
      console.error('[WhatsApp Webhook] process error:', err instanceof Error ? err.message : err);
    }
  });

  return new NextResponse('EVENT_RECEIVED', {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}

function extractMessageContent(msg: WhatsAppMessage): {
  content: string;
  lat: number | null;
  lng: number | null;
  kind: 'text' | 'location' | 'unsupported' | 'ignore';
} {
  if (msg.type === 'reaction' || msg.type === 'system') {
    return { content: '', lat: null, lng: null, kind: 'ignore' };
  }
  if (msg.type === 'text') {
    const body = msg.text?.body?.trim() || '';
    return body
      ? { content: body, lat: null, lng: null, kind: 'text' }
      : { content: '', lat: null, lng: null, kind: 'ignore' };
  }
  if (msg.type === 'button') {
    const text = msg.button?.text?.trim() || '';
    return text
      ? { content: text, lat: null, lng: null, kind: 'text' }
      : { content: '', lat: null, lng: null, kind: 'ignore' };
  }
  if (msg.type === 'interactive') {
    const text =
      msg.interactive?.button_reply?.title?.trim() ||
      msg.interactive?.list_reply?.title?.trim() ||
      '';
    return text
      ? { content: text, lat: null, lng: null, kind: 'text' }
      : { content: '', lat: null, lng: null, kind: 'ignore' };
  }
  if (msg.type === 'location') {
    const lat = msg.location?.latitude;
    const lng = msg.location?.longitude;
    if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
      return { content: 'usar mi ubicación', lat, lng, kind: 'location' };
    }
  }
  return { content: '', lat: null, lng: null, kind: 'unsupported' };
}

async function findUserByPhone(from: string) {
  const digits = normalizeWhatsAppPhone(from);
  if (digits.length < 10) return null;
  const last10 = digits.slice(-10);
  const [user] = await db
    .select({ id: users.id, firstName: users.firstName, role: users.role })
    .from(users)
    .where(sql`regexp_replace(COALESCE(${users.phoneNumber}, ''), '\\D', '', 'g') LIKE ${'%' + last10}`)
    .limit(1);
  return user ?? null;
}

async function handleLeadMessage(params: {
  from: string;
  waMessageId: string;
  extracted: ReturnType<typeof extractMessageContent>;
  phoneNumberId: string | null;
}): Promise<void> {
  const { from, waMessageId, extracted, phoneNumberId } = params;
  const leadId = `wa_lead:${from}`;
  const conversation = await findOrCreateBunzyConversation(leadId);
  if (!conversation) {
    await sendWhatsAppText({
      to: from,
      body:
        '🐰 ¡Hola! Soy Bunzy, el asistente oficial de Rabbitty. Descarga la app e inicia sesión con este mismo número: ' +
        'https://rabbitty.me/download · ¿Tienes negocio? https://rabbitty.me/negocios',
      phoneNumberId,
    });
    return;
  }

  const [leadMessage] = await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      senderId: leadId,
      content: extracted.content,
      type: extracted.lat != null && extracted.lng != null ? 'LOCATION' : 'TEXT',
      metadata: {
        channel: 'WHATSAPP',
        lead: true,
        waMessageId,
        ...(extracted.lat != null && extracted.lng != null
          ? { lat: extracted.lat, lng: extracted.lng }
          : {}),
      },
      clientMessageId: `wa:${waMessageId}`,
    })
    .onConflictDoNothing({ target: [messages.conversationId, messages.clientMessageId] })
    .returning();
  if (!leadMessage) return;

  await db
    .update(conversations)
    .set({ lastMessageAt: new Date(), updatedAt: new Date() })
    .where(eq(conversations.id, conversation.id))
    .catch(() => {});

  let replyText: string;
  try {
    const reply = await generateBunzyGuestReply({
      content: extracted.content,
      channel: 'whatsapp',
      conversationId: conversation.id,
    });
    replyText = reply.content;
  } catch (err) {
    console.error('[WhatsApp Webhook] guest reply error:', err instanceof Error ? err.message : err);
    replyText =
      '🐰 ¡Hola! Soy Bunzy de Rabbitty. Descarga la app en https://rabbitty.me/download e inicia sesión con este número, o afilia tu negocio en https://rabbitty.me/negocios.';
  }

  await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      senderId: 'bot',
      content: replyText,
      type: 'TEXT',
      clientMessageId: `bot:wa:${waMessageId}`,
    })
    .onConflictDoNothing({ target: [messages.conversationId, messages.clientMessageId] });

  await db
    .update(conversations)
    .set({ lastMessageAt: new Date(), updatedAt: new Date() })
    .where(eq(conversations.id, conversation.id))
    .catch(() => {});

  const sent = await sendWhatsAppText({ to: from, body: replyText, phoneNumberId });
  if (!sent.ok) console.error('[WhatsApp Webhook] lead reply send failed:', sent.error);
}

async function findOrCreateBunzyConversation(userId: string) {
  const existing = await db.query.conversations.findFirst({
    where: or(
      and(eq(conversations.participant1, userId), eq(conversations.participant2, 'bot')),
      and(eq(conversations.participant1, 'bot'), eq(conversations.participant2, userId)),
    ),
  });
  if (existing) return existing;

  const [created] = await db
    .insert(conversations)
    .values({
      participant1: userId,
      participant2: 'bot',
      kind: 'DIRECT',
      audience: 'BUSINESS',
    })
    .returning();
  return created;
}

async function processWhatsAppWebhook(payload: WhatsAppWebhookPayload): Promise<void> {
  if (payload.object && payload.object !== 'whatsapp_business_account') return;

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field && change.field !== 'messages') continue;
      const value = change.value;
      if (!value || !Array.isArray(value.messages) || value.messages.length === 0) continue;
      const phoneNumberId = value.metadata?.phone_number_id || null;
      for (const msg of value.messages) {
        await handleInboundMessage(msg, phoneNumberId);
      }
    }
  }
}

async function handleInboundMessage(
  msg: WhatsAppMessage,
  phoneNumberId: string | null,
): Promise<void> {
  const from = normalizeWhatsAppPhone(msg.from || '');
  const waMessageId = msg.id?.trim() || '';
  if (!from || !waMessageId) return;

  const extracted = extractMessageContent(msg);
  if (extracted.kind === 'ignore') return;

  if (extracted.kind === 'unsupported' || !extracted.content) {
    await sendWhatsAppText({ to: from, body: NON_TEXT_REPLY, phoneNumberId });
    return;
  }

  const user = await findUserByPhone(from);

  if (!user) {
    await handleLeadMessage({ from, waMessageId, extracted, phoneNumberId });
    return;
  }

  const conversation = await findOrCreateBunzyConversation(user.id);
  if (!conversation) {
    console.error('[WhatsApp Webhook] no se pudo crear conversación Bunzy');
    return;
  }

  const [userMessage] = await db
    .insert(messages)
    .values({
      conversationId: conversation.id,
      senderId: user.id,
      content: extracted.content,
      type: extracted.lat != null && extracted.lng != null ? 'LOCATION' : 'TEXT',
      metadata: {
        channel: 'WHATSAPP',
        waMessageId,
        ...(extracted.lat != null && extracted.lng != null
          ? { lat: extracted.lat, lng: extracted.lng }
          : {}),
      },
      clientMessageId: `wa:${waMessageId}`,
    })
    .onConflictDoNothing({ target: [messages.conversationId, messages.clientMessageId] })
    .returning();

  // Reintento de Meta: ya procesamos este wamid, no duplicar respuesta.
  if (!userMessage) return;

  await db
    .update(conversations)
    .set({ lastMessageAt: new Date(), updatedAt: new Date() })
    .where(eq(conversations.id, conversation.id))
    .catch(() => {});

  let replyText: string;
  try {
    const reply = await generateBunzyReply({
      userId: user.id,
      conversationId: conversation.id,
      content: extracted.content,
      lat: extracted.lat,
      lng: extracted.lng,
      channel: 'whatsapp',
    });

    const botMetadata = reply.metadata
      ? { kind: 'BUSINESS', ...reply.metadata }
      : reply.options?.length
        ? { kind: 'OPTIONS', options: reply.options }
        : reply.orderDraft
          ? { kind: 'ORDER', orderDraft: reply.orderDraft }
          : reply.transferRequest
            ? { kind: 'TRANSFER_REQUEST', transferRequest: reply.transferRequest }
            : reply.receiveQr
              ? { kind: 'RECEIVE_QR', receiveQr: reply.receiveQr }
              : null;

    await db
      .insert(messages)
      .values({
        conversationId: conversation.id,
        senderId: 'bot',
        content: reply.content,
        type: reply.type,
        metadata: botMetadata,
        clientMessageId: `bot:wa:${waMessageId}`,
      })
      .onConflictDoNothing({ target: [messages.conversationId, messages.clientMessageId] });

    replyText = reply.content;
    if (reply.transferRequest) {
      replyText += '\n\nPara confirmar la transferencia, ábrela en la app de Rabbitty.';
    } else if (reply.receiveQr) {
      replyText += '\n\nMuestra tu QR desde la app de Rabbitty.';
    } else if (reply.orderDraft) {
      replyText += '\n\nPuedes continuar tu pedido en la app de Rabbitty.';
    }
  } catch (err) {
    console.error('[WhatsApp Webhook] Bunzy reply error:', err instanceof Error ? err.message : err);
    replyText = '🐰 Tuve un problema al responder. Intenta de nuevo en un momento o abre la app de Rabbitty.';
  }

  await db
    .update(conversations)
    .set({ lastMessageAt: new Date(), updatedAt: new Date() })
    .where(eq(conversations.id, conversation.id))
    .catch(() => {});

  const sent = await sendWhatsAppText({ to: from, body: replyText, phoneNumberId });
  if (!sent.ok) {
    console.error('[WhatsApp Webhook] reply send failed:', sent.error);
  }
}

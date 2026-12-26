import { NextRequest, NextResponse } from 'next/server';
import {
  buildVoiceRecordXml,
  isSignalWireVoiceConfigured,
  publicAppUrl,
  verifySignalWireVoiceRequest,
} from '@/lib/signalwireVoice';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * SignalWire · llamada entrante para verificación de número de WhatsApp Meta.
 *
 * En el Dashboard de SignalWire, en el número dedicado a WhatsApp:
 *   Voice → When a call comes in → LaML Webhooks → esta URL.
 * Si no hay WHATSAPP_VOICE_WEBHOOK_SECRET ni SIGNALWIRE_SIGNING_KEY, no responde.
 * Contesta con <Record transcribe="true"> para grabar la llamada y recibir
 * TranscriptionText en el callback (más fiable con la voz sintética de Meta).
 */
async function handle(req: NextRequest) {
  if (!isSignalWireVoiceConfigured()) {
    return new NextResponse('Webhook de voz no configurado', { status: 503 });
  }

  const url = new URL(req.url);
  const rawBody = req.method === 'POST' ? await req.text() : '';
  if (!verifySignalWireVoiceRequest(req, url, rawBody)) {
    return new NextResponse('No autorizado', { status: 403 });
  }

  const inbound = new URLSearchParams(rawBody);
  const callback = new URL(`${publicAppUrl()}/api/whatsapp/signalwire/voice/transcribe`);
  const secret = url.searchParams.get('secret');
  if (secret) callback.searchParams.set('secret', secret);
  const to = inbound.get('To') || url.searchParams.get('To') || '';
  const from = inbound.get('From') || url.searchParams.get('From') || '';
  const callSid = inbound.get('CallSid') || url.searchParams.get('CallSid') || '';
  if (to) callback.searchParams.set('to', to);
  if (from) callback.searchParams.set('from', from);
  if (callSid) callback.searchParams.set('callSid', callSid);

  return new NextResponse(buildVoiceRecordXml(callback.toString()), {
    status: 200,
    headers: { 'content-type': 'text/xml; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function POST(req: NextRequest) {
  return handle(req);
}

export async function GET(req: NextRequest) {
  return handle(req);
}

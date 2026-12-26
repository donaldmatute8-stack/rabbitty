import { NextRequest, NextResponse } from 'next/server';
import {
  buildVoiceGatherXml,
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
 * Contesta con <Gather> sin hablar antes para escuchar el código que lee Meta.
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

  const action = new URL(`${publicAppUrl()}/api/whatsapp/signalwire/voice/collect`);
  const secret = url.searchParams.get('secret');
  if (secret) action.searchParams.set('secret', secret);
  // Conservar otros params de SignalWire no hace daño; solo pasamos el secreto.

  return new NextResponse(buildVoiceGatherXml(action.toString()), {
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

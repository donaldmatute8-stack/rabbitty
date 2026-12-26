import { after, NextRequest, NextResponse } from 'next/server';
import {
  buildVoiceResultXml,
  extractVerificationCode,
  handleCapturedVerificationCode,
  isSignalWireVoiceConfigured,
  verifySignalWireVoiceRequest,
} from '@/lib/signalwireVoice';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * SignalWire · resultado del <Gather> de la llamada de verificación Meta.
 * SignalWire manda SpeechResult (speech) y/o Digits (DTMF) por form-urlencoded.
 * Respondemos cXML al instante y procesamos el código en `after()`.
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

  const params = new URLSearchParams(rawBody);
  const forQuery = url.searchParams;
  const pick = (key: string) => params.get(key) || forQuery.get(key) || '';

  const code = extractVerificationCode({
    speech: pick('SpeechResult'),
    digits: pick('Digits'),
  });
  const from = pick('From') || pick('Caller');
  const to = pick('To') || pick('Called');
  const callSid = pick('CallSid');

  after(async () => {
    try {
      await handleCapturedVerificationCode({ code, from, to, callSid });
    } catch (err) {
      console.error(
        '[WhatsApp voice collect] error:',
        err instanceof Error ? err.message : err,
      );
    }
  });

  return new NextResponse(buildVoiceResultXml(Boolean(code)), {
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

import { after, NextRequest, NextResponse } from 'next/server';
import {
  extractVerificationCode,
  handleCapturedVerificationCode,
  isSignalWireVoiceConfigured,
  verifySignalWireVoiceRequest,
} from '@/lib/signalwireVoice';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * SignalWire · callback de transcripción de <Record transcribe="true">.
 * Recibe TranscriptionText (form-urlencoded) con el texto de la llamada de Meta.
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

  const transcript = pick('TranscriptionText');
  const status = pick('TranscriptionStatus');
  const code = extractVerificationCode({ speech: transcript });
  const from = pick('from') || pick('From');
  const to = pick('to') || pick('To');
  const callSid = pick('callSid') || pick('CallSid');

  after(async () => {
    try {
      await handleCapturedVerificationCode({
        code: status && status.toLowerCase() !== 'completed' ? null : code,
        from,
        to,
        callSid,
      });
    } catch (err) {
      console.error(
        '[WhatsApp voice transcribe] error:',
        err instanceof Error ? err.message : err,
      );
    }
  });

  return new NextResponse('OK', {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}

export async function POST(req: NextRequest) {
  return handle(req);
}

export async function GET(req: NextRequest) {
  return handle(req);
}

import { NextResponse } from 'next/server';
import {
  isSignalWireConfigured,
  isTelegramGatewayConfigured,
  isTextbeeConfigured,
} from '@/lib/sms';

export const dynamic = 'force-dynamic';

/**
 * Configuración pública y NO sensible del OTP.
 * Permite que la UI bloquee SMS en México mientras TextBee no esté configurado,
 * y lo habilite automáticamente cuando lo esté (sin redeploy del cliente).
 */
export async function GET() {
  return NextResponse.json(
    {
      smsMx: isTextbeeConfigured(),
      smsUs: isSignalWireConfigured(),
      telegramGateway: isTelegramGatewayConfigured(),
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}

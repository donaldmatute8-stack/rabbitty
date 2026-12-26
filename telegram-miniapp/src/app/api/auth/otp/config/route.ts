import { NextResponse } from 'next/server';
import { isWhatsAppOtpReady } from '@/lib/whatsapp';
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
  const whatsapp = await isWhatsAppOtpReady();
  return NextResponse.json(
    {
      smsMx: isTextbeeConfigured(),
      smsUs: isSignalWireConfigured(),
      telegramGateway: isTelegramGatewayConfigured(),
      whatsapp,
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}

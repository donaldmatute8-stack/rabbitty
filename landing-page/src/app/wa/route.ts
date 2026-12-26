import { NextRequest } from 'next/server';
import { redirectToBunzyWhatsApp } from '@/lib/waTracking';

export const dynamic = 'force-dynamic';

/** Link con tracking: /wa?src=<origen>&utm_campaign=... */
export async function GET(req: NextRequest) {
  return redirectToBunzyWhatsApp(req);
}

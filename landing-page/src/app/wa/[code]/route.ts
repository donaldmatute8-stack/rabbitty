import { NextRequest } from 'next/server';
import { redirectToBunzyWhatsApp } from '@/lib/waTracking';

export const dynamic = 'force-dynamic';

/** Link corto con tracking para bio/descripción: /wa/<codigo> */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  return redirectToBunzyWhatsApp(req, code);
}

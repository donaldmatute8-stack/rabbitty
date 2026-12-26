import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { ref = 'general', device = 'unknown', userAgent = '' } = body;

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
    const referer = req.headers.get('referer') || '';

    const dbUrl = process.env.CORE_DATABASE_URL || process.env.DATABASE_URL;

    if (dbUrl) {
      try {
        const postgres = (await import('postgres')).default;
        const sql = postgres(dbUrl, { ssl: 'require', max: 1 });

        // La tabla ya existe (creada por admin). CREATE puede fallar por
        // permisos del rol de landing y no debe bloquear el INSERT.
        try {
          await sql`
            INSERT INTO qr_telemetry_events (
              campaign_ref, device_type, user_agent, ip_address, referrer
            ) VALUES (
              ${ref}, ${device}, ${userAgent}, ${ip}, ${referer}
            );
          `;
        } catch (insertErr) {
          console.error('[Telemetry DB Insert Error]:', insertErr);
        }

        await sql.end();
      } catch (dbErr) {
        console.error('[Telemetry DB Error]:', dbErr);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error recording telemetry';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

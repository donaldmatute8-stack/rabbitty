import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { auditEntries } from '@/db/schema';
import { getWhatsAppTemplate } from '@/lib/whatsappTemplates';
import {
  isWhatsAppConfigured,
  maskWhatsAppPhone,
  sendWhatsAppTemplate,
} from '@/lib/whatsapp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * ── Envío interno de plantillas WhatsApp (S2S) ───────────────────────────────
 *
 * Lo usa la landing y los flujos de negocio para seguimiento automatizado por
 * plantilla (UTILITY/MARKETING) fuera de la ventana de 24 h. Auth: header
 * `x-whatsapp-secret` contra WHATSAPP_S2S_SECRET (fail-closed).
 */
function timingSafeEqualString(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export async function POST(req: NextRequest) {
  const expected = process.env.WHATSAPP_S2S_SECRET || '';
  if (!expected) {
    return NextResponse.json({ success: false, error: 'whatsapp_s2s_not_configured' }, { status: 503 });
  }
  const provided = req.headers.get('x-whatsapp-secret') || '';
  if (!provided || !timingSafeEqualString(provided, expected)) {
    return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
  }
  if (!isWhatsAppConfigured()) {
    return NextResponse.json({ success: false, error: 'whatsapp_not_configured' }, { status: 503 });
  }

  const body = (await req.json().catch(() => null)) as
    | {
        to?: unknown;
        templateKey?: unknown;
        params?: unknown;
        language?: unknown;
        buttonUrlSuffix?: unknown;
        buttonIndex?: unknown;
      }
    | null;
  if (!body) {
    return NextResponse.json({ success: false, error: 'JSON inválido' }, { status: 400 });
  }

  const to = String(body.to || '').trim();
  const templateKey = String(body.templateKey || '').trim();
  const params = Array.isArray(body.params)
    ? body.params.map((p) => String(p ?? '').slice(0, 300))
    : [];
  const def = getWhatsAppTemplate(templateKey);
  if (!to || !def) {
    return NextResponse.json({ success: false, error: 'to o templateKey inválido' }, { status: 400 });
  }
  if (params.length !== def.bodyParams.length) {
    return NextResponse.json(
      {
        success: false,
        error: `La plantilla ${def.name} espera ${def.bodyParams.length} parámetros y recibió ${params.length}`,
      },
      { status: 400 },
    );
  }

  const result = await sendWhatsAppTemplate({
    to,
    name: def.name,
    language: typeof body.language === 'string' && body.language ? body.language : def.language,
    bodyParams: params,
    buttonUrlSuffix:
      typeof body.buttonUrlSuffix === 'string' ? body.buttonUrlSuffix : undefined,
  });

  // Evidencia para medición/auditoría (sin guardar el número completo).
  try {
    await db.insert(auditEntries).values({
      userId: 'system',
      action: 'WHATSAPP_TEMPLATE_SENT',
      resource: 'whatsapp_template',
      resourceId: def.name,
      details: JSON.stringify({
        templateKey: def.key,
        category: def.category,
        to: maskWhatsAppPhone(to),
        ok: result.ok,
        messageId: result.messageId || null,
        error: result.ok ? null : result.error || null,
      }),
    });
  } catch (err) {
    console.warn('[WhatsApp template] audit log falló:', err instanceof Error ? err.message : err);
  }

  return NextResponse.json(
    {
      success: result.ok,
      template: def.name,
      messageId: result.messageId || null,
      error: result.ok ? undefined : result.error || 'send_failed',
    },
    { status: result.ok ? 200 : 502 },
  );
}

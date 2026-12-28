import { NextResponse } from 'next/server';
import { logLandingEvent } from '@/lib/waTracking';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID || process.env.ADMIN_TELEGRAM_IDS || '798431743';

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const MIN_FILL_TIME_MS = 2500;

const hitsByIp = new Map<string, number[]>();

const CATEGORY_BY_NICHE: Record<string, string> = {
  restaurant: 'Restaurante',
  cafe: 'Cafetería',
  bar: 'Bar',
  bakery: 'Cafetería',
  pizza: 'Restaurante',
  tacos: 'Restaurante',
  barbershop: 'Belleza y Spa',
  fitness: 'Gimnasio',
  retail: 'Tienda de Ropa',
  services: 'Servicios de Salud',
  other: 'Restaurante',
  // Compatibilidad con el formulario viejo de la landing:
  food: 'Restaurante',
  entertainment: 'Entretenimiento',
};

// Compatibilidad con el formulario anterior. El alta nueva usa capacidad
// dinámica: ventas mensuales × recompensa × meses de cobertura.
const LEGACY_PACKAGES: Record<string, number> = {
  Starter: 10000,
  Growth: 20000,
  Pro: 50000,
  Enterprise: 100000,
};

const CAPACITY_MIN = 1_000;
const CAPACITY_MAX = 200_000;

function roundCapacity(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value < 5_000) return Math.round(value / 500) * 500;
  if (value < 20_000) return Math.round(value / 1_000) * 1_000;
  return Math.round(value / 5_000) * 5_000;
}

function resolveCapacity(data: Record<string, unknown>, rewardPercentage: number): {
  capacity: number;
  monthlySales: number;
  coverageMonths: number;
  legacyPackage: string | null;
} {
  const packageInput = str(data.package) || str(data.packageCode);
  const legacyPackage = Object.prototype.hasOwnProperty.call(LEGACY_PACKAGES, packageInput)
    ? packageInput
    : null;

  const salesRaw = Number(data.monthlySales);
  const monthsRaw = Number(data.coverageMonths);
  const requestedRaw = Number(data.capacityRequested);
  const monthlySales = Number.isFinite(salesRaw) && salesRaw > 0 ? Math.min(5_000_000, salesRaw) : 0;
  const coverageMonths = Number.isFinite(monthsRaw) && monthsRaw > 0 ? Math.min(3, Math.max(0.5, monthsRaw)) : 2;

  let capacity = Number.isFinite(requestedRaw) && requestedRaw > 0 ? requestedRaw : 0;
  if (!(capacity > 0) && monthlySales > 0) {
    capacity = monthlySales * (rewardPercentage / 100) * coverageMonths;
  }
  if (!(capacity > 0) && legacyPackage) capacity = LEGACY_PACKAGES[legacyPackage];

  return {
    capacity: Math.min(CAPACITY_MAX, Math.max(CAPACITY_MIN, roundCapacity(capacity))),
    monthlySales,
    coverageMonths,
    legacyPackage,
  };
}

/** Normaliza un celular MX a E.164 (52 + 10 dígitos) o null. */
function normalizePhone(value: string): string | null {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('521')) digits = `52${digits.slice(3)}`;
  if (digits.length === 12 && digits.startsWith('52')) return `+${digits}`;
  if (digits.length === 10) return `+52${digits}`;
  return null;
}

function makeSlug(name: string): string {
  const base = slug(name).slice(0, 34) || 'negocio';
  return `${base}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

function str(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hitsByIp.get(ip) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  recent.push(now);
  hitsByIp.set(ip, recent);
  if (hitsByIp.size > 5000) hitsByIp.clear();
  return recent.length > RATE_LIMIT_MAX;
}

async function geocode(query: string): Promise<{ lat: number; lng: number } | null> {
  if (!query || slug(query) === 'por-confirmar') return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'RabbittyLanding/1.0 (contacto@rabbitty.me)' },
      signal: AbortSignal.timeout(4000),
    });
    const json = (await res.json()) as Array<{ lat: string; lon: string }>;
    if (Array.isArray(json) && json[0]) {
      const lat = parseFloat(json[0].lat);
      const lng = parseFloat(json[0].lon ?? json[0].lat);
      if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
  } catch {
    // Geocoding is best-effort; fall through to null.
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const data = (await req.json()) as Record<string, unknown>;

    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';

    if (str(data.website)) {
      return NextResponse.json({ ok: true });
    }

    const submittedAt = Number(data._ts);
    if (Number.isFinite(submittedAt) && Date.now() - submittedAt < MIN_FILL_TIME_MS) {
      return NextResponse.json({ ok: true, spam: true });
    }

    if (isRateLimited(ip)) {
      return NextResponse.json({ ok: false, error: 'rate_limited' }, { status: 429 });
    }

    const negocio = str(data.negocio);
    const telefonoRaw = str(data.telefono);
    const telefono = normalizePhone(telefonoRaw);
    const email = str(data.email).toLowerCase();
    const nombre = str(data.nombre);
    const ubicacion = str(data.ubicacion);

    // Modelo de participación: POS (caja/mesas/KDS) o LITE (solo puntos/Bunz).
    // Si no viene, se conserva el comportamiento actual (POS).
    const participationModel =
      str(data.participationModel).toUpperCase() === 'LITE' ? 'LITE' : 'POS';
    const nicheId = str(data.niche) || str(data.nicheId) || slug(str(data.tipo)) || 'other';
    const nicheName = str(data.nicheName) || CATEGORY_BY_NICHE[nicheId] || 'Otro';
    const category = CATEGORY_BY_NICHE[nicheId] || 'Restaurante';

    const rewardRaw = Number(data.rewardPercentage);
    const rewardPercentage = Number.isFinite(rewardRaw)
      ? Math.min(50, Math.max(10, Math.round(rewardRaw)))
      : 10;

    const capacityInfo = resolveCapacity(data, rewardPercentage);
    const creditLimit = capacityInfo.capacity;
    const packageCode = capacityInfo.legacyPackage ?? 'DYNAMIC';
    const packageName = capacityInfo.legacyPackage
      ? capacityInfo.legacyPackage
      : 'Capacidad dinámica';
    const signature = str(data.signature);
    const acceptedTerms = data.acceptedTerms === true;
    const signatureDate = str(data.signatureDate) || new Date().toISOString();

    const fields: Record<string, string> = {};
    if (!nicheId || nicheId === 'other') fields.niche = 'required';
    if (negocio.length < 2) fields.negocio = 'required';
    if (nombre.length < 2) fields.nombre = 'required';
    if (!isValidEmail(email)) fields.email = 'invalid';
    if (!telefono) fields.telefono = 'invalid';
    if (ubicacion.length < 4) fields.ubicacion = 'required';
    if (!signature || signature.length < 3) fields.signature = 'required';
    if (!acceptedTerms) fields.terms = 'required';

    if (Object.keys(fields).length > 0) {
      console.warn('[Landing Apply] Validación fallida:', fields);
      return NextResponse.json({ ok: false, error: 'validation_failed', fields }, { status: 400 });
    }

    const billingPeriod = str(data.billingPeriod) === 'monthly' ? 'monthly' : 'yearly';
    const setupBunz = null;
    const initialVaultBunz = null;

    const msg = `🆕 *Nueva solicitud negocio Rabbitty*\n\n` +
      `🏪 *Negocio:* ${negocio || 'N/A'}\n` +
      `📦 *Capacidad:* ${creditLimit.toLocaleString('es-MX')} Bunz (${capacityInfo.coverageMonths} meses)\n` +
      `💵 *Ventas mensuales:* ${capacityInfo.monthlySales ? '$' + capacityInfo.monthlySales.toLocaleString('es-MX') : 'N/A'}\n` +
      `🔄 *Periodicidad:* ${billingPeriod === 'yearly' ? 'Anual (-20% Ahorro)' : 'Mensual'}\n` +
      `🧩 *Modelo:* ${participationModel === 'LITE' ? 'LITE · solo puntos' : 'POS'}\n` +
      `📂 *Nicho:* ${nicheName} (${nicheId})\n` +
      `💰 *Recompensa:* ${rewardPercentage}% en Bunz\n` +
      `✍️ *Firma:* ${signature || 'N/A'}\n` +
      `👤 *Contacto:* ${nombre || 'N/A'}\n` +
      `📱 *Teléfono:* ${telefono || 'N/A'}\n` +
      `✉️ *Email:* ${email || 'N/A'}\n` +
      `📍 *Ubicación:* ${ubicacion || 'N/A'}\n` +
      `🔍 *Cómo supo:* ${str(data.como_supo) || 'N/A'}\n` +
      `📊 *UTM:* ${str(data.utm_source) || 'directo'}\n` +
      `💬 *Mensaje:* ${str(data.mensaje) || 'N/A'}`;

    let telegramSent = false;
    if (BOT_TOKEN) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: CHAT_ID, text: msg, parse_mode: 'Markdown' }),
        });
        const result = await res.json();
        telegramSent = Boolean(result?.ok);
        if (!telegramSent) console.error('[Landing Apply] Telegram respondió sin ok:', result);
      } catch (e) {
        console.error('[Landing Apply] Error enviando a Telegram:', e);
      }
    } else {
      console.error('[Landing Apply] TELEGRAM_BOT_TOKEN no configurado');
    }

    let geoSource: 'browser' | 'geocoded' | 'fallback' = 'fallback';
    let lat = Number(data.lat);
    let lng = Number(data.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      geoSource = 'browser';
    } else {
      const geo = await geocode(ubicacion);
      if (geo) {
        lat = geo.lat;
        lng = geo.lng;
        geoSource = 'geocoded';
      } else {
        lat = 19.4326;
        lng = -99.1332;
        geoSource = 'fallback';
      }
    }

    const normalized = {
      source: 'web_onboarding',
      submittedAt: new Date().toISOString(),
      nicheId,
      nicheName,
      participationModel,
      rewardPercentage,
      packageCode,
      packageName,
      creditLimit,
      monthlySales: capacityInfo.monthlySales,
      coverageMonths: capacityInfo.coverageMonths,
      capacityRequested: creditLimit,
      billingPeriod,
      signature,
      acceptedTerms,
      signatureDate,
      contractVersion: str(data.contractVersion) || '2026.11-v1.2',
      acceptedIp: ip,
      acceptedUserAgent: req.headers.get('user-agent') || null,
      contactName: nombre,
      phone: telefono,
      email,
      setupBunz,
      initialVaultBunz,
      monthlyBunz: null,
      annualBunz: null,
      geoSource,
      geoNeedsReview: geoSource === 'fallback',
      utm: {
        source: str(data.utm_source) || null,
        medium: str(data.utm_medium) || null,
        campaign: str(data.utm_campaign) || null,
        content: str(data.utm_content) || null,
        term: str(data.utm_term) || null,
        gclid: str(data.gclid) || null,
      },
      referrer: str(data.referrer) || null,
      comoSupo: str(data.como_supo) || null,
      raw: data,
    };

    let persisted = false;
    let existedBefore = false;
    let newBusinessId = '';
    const dbUrl = process.env.CORE_DATABASE_URL;
    if (dbUrl) {
      try {
        const postgres = (await import('postgres')).default;
        const sql = postgres(dbUrl, { ssl: 'require', max: 1 });

        // Buscar si ya existe un usuario registrado con el email o teléfono del solicitante
        let ownerId: string | null = null;
        if (email) {
          const userByEmail = await sql`SELECT id FROM "users" WHERE email = ${email} LIMIT 1`;
          if (userByEmail.length > 0) ownerId = userByEmail[0].id;
        }
        if (!ownerId && telefono) {
          const last10 = telefono.replace(/\D/g, '').slice(-10);
          const userByPhone = await sql`
            SELECT id FROM "users"
            WHERE regexp_replace("phoneNumber", '\\D', '', 'g') LIKE ${'%' + last10}
            LIMIT 1
          `;
          if (userByPhone.length > 0) ownerId = userByPhone[0].id;
        }

        if (!ownerId) {
          // Si no existe, crear un usuario independiente para este solicitante
          const newApplicant = await sql`
            INSERT INTO "users" (id, "telegramId", "firstName", "lastName", email, "phoneNumber", "role")
            VALUES (gen_random_uuid(), ${'WEB_' + Date.now()}, ${nombre || 'Emprendedor'}, '(Afiliado)', ${email}, ${telefono}, 'AFFILIATE')
            RETURNING id
          `;
          ownerId = newApplicant[0].id;
        }

        const placeholderOwnerId = ownerId;

        const existing = await sql`
          SELECT id FROM "ownedBusinesses" WHERE "ownerId" = ${placeholderOwnerId} LIMIT 1
        `;

        if (existing.length === 0) {
          const businessSlug = makeSlug(negocio);
          const inserted = await sql`
            INSERT INTO "ownedBusinesses" (
              id, "ownerId", name, slug, category, niche, "participationModel", package, "creditLimit", "creditUsed",
              description, address, lat, lng, "rewardPercentage", status,
              "onboardingCompletedAt", "verificationMethod", "verificationData", "createdAt", "updatedAt"
            ) VALUES (
              gen_random_uuid(),
              ${placeholderOwnerId},
              ${negocio},
              ${businessSlug},
              ${category},
              ${nicheId},
              ${participationModel},
              ${packageCode},
              ${creditLimit},
              0,
              ${`Alta web: ${packageName} · ${rewardPercentage}% en Bunz`},
              ${ubicacion},
              ${lat},
              ${lng},
              ${rewardPercentage},
              'PENDING',
              NOW(),
              'web_onboarding',
              ${JSON.stringify(normalized)},
              NOW(),
              NOW()
            ) RETURNING id
          `;

          if (inserted.length > 0) {
            newBusinessId = inserted[0].id;
            persisted = true;

            // Topes del piloto para que el tenant nuevo pueda emitir/redimir
            // en cuanto sea aprobado. Idempotente por affiliateId.
            try {
              await sql`
                INSERT INTO "bunz_economic_limits" (
                  "affiliateId", "pilotEnabled", "periodDays",
                  "maxEmissionBunz", "maxRedemptionBunz", "maxSettlementBunz", "notes"
                ) VALUES (
                  ${newBusinessId}, true, 7, 5000, 5000, 2000, 'Alta web'
                )
                ON CONFLICT ("affiliateId") DO NOTHING
              `;
            } catch (limitsErr) {
              console.error('[Landing Apply] No se pudieron crear los topes Bunz:', limitsErr);
            }

            console.log('[Landing Apply] Negocio insertado en DB:', newBusinessId);
          }
        } else {
          newBusinessId = existing[0].id;
          existedBefore = true;
          persisted = true;
          console.log('[Landing Apply] El dueño ya tiene un negocio:', newBusinessId);
        }

        await sql.end();
      } catch (dbErr) {
        console.error('[Landing Apply] Error insertando en Neon DB:', dbErr);
      }
    } else {
      console.error('[Landing Apply] CORE_DATABASE_URL no configurada');
    }

    const resendKey =
      process.env.RESEND_API_KEY || process.env.AUTH_RESEND_KEY || process.env.RESEND_KEY;
    const waChatUrl = 'https://www.rabbitty.me/wa?src=email_application_received&utm_campaign=alta_negocios';
    let emailed = false;
    if (email && resendKey) {
      try {
        const businessName = negocio || 'Tu negocio';
        const applicantName = nombre || 'Emprendedor';
        const adminLoginUrl =
          process.env.NEXT_PUBLIC_BUSINESS_LOGIN_URL || 'https://admin.rabbitty.me/login';
        // Canal principal: app nativa (App Store).
        // Telegram queda solo como respaldo, no como ruta de entrada.
        const appDownloadUrl =
          process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL || 'https://rabbitty.me/download';

        const emailHtml = `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body style="margin: 0; padding: 20px; background-color: #05020A; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #FFFFFF;">
              <div style="max-width: 580px; margin: 0 auto; background: linear-gradient(180deg, #130725 0%, #0A0314 100%); border-radius: 28px; border: 1px solid rgba(244, 63, 94, 0.35); overflow: hidden; box-shadow: 0 0 50px rgba(233, 30, 99, 0.25);">
                <div style="background: linear-gradient(135deg, rgba(244, 63, 94, 0.15), rgba(168, 85, 247, 0.15)); padding: 32px 24px; text-align: center; border-bottom: 1px solid rgba(255, 255, 255, 0.06);">
                  <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: #F43F5E;">¡Solicitud Recibida!</h1>
                  <p style="margin: 6px 0 0 0; font-size: 13px; color: #C084FC;">${businessName}</p>
                </div>
                <div style="padding: 32px 28px;">
                  <div style="background: rgba(255,255,255,0.03); border-radius: 18px; padding: 22px; margin-bottom: 24px; border: 1px solid rgba(255,255,255,0.08);">
                    <p style="font-size: 15px; line-height: 1.6; color: #E2E8F0; margin: 0 0 12px 0;">
                      Hola <strong>${applicantName}</strong>,
                    </p>
                    <p style="font-size: 14px; line-height: 1.6; color: #CBD5E1; margin: 0 0 12px 0;">
                      Hemos recibido tu registro para incorporar a <strong>${businessName}</strong> a la red oficial de comercios afiliados de Rabbitty.
                    </p>
                    <p style="font-size: 14px; line-height: 1.6; color: #CBD5E1; margin: 0;">
                      ⏱️ <strong>Tiempo estimado de revisión:</strong> Entre 2 y 24 horas. Nuestro equipo validará los datos de tu ubicación y la tasa de recompensas propuesta.
                    </p>
                  </div>
                  <div style="background: linear-gradient(135deg, rgba(244,63,94,0.12), rgba(168,85,247,0.12)); border-radius: 18px; padding: 20px; text-align: center; margin-bottom: 24px; border: 1px solid rgba(244,63,94,0.25);">
                    <h3 style="margin: 0 0 8px 0; color: #FFF; font-size: 16px; font-weight: 800;">🔗 Tu solicitud está en revisión</h3>
                    <p style="margin: 0 0 16px 0; color: #E2E8F0; font-size: 13px; line-height: 1.5;">Te avisamos en cuanto esté aprobada. Entonces podrás entrar a tu panel con tu correo o teléfono.</p>
                    <a href="${adminLoginUrl}" style="display: inline-block; background: #F43F5E; color: #FFF; font-weight: 800; font-size: 14px; padding: 14px 28px; border-radius: 12px; text-decoration: none; box-shadow: 0 0 15px rgba(244,63,94,0.4);">Portal de negocios</a>
                    <p style="margin: 14px 0 0 0;">
                      <a href="${waChatUrl}" style="display: inline-block; background: #25D366; color: #06210F; font-weight: 900; font-size: 13px; padding: 12px 24px; border-radius: 12px; text-decoration: none;">Hablar con Bunzy por WhatsApp</a>
                    </p>
                    <p style="margin: 12px 0 0 0; color: #94A3B8; font-size: 11px;">¿Prefieres la app? <a href="${appDownloadUrl}" style="color: #F43F5E; text-decoration: underline;">Descarga Rabbitty</a>.</p>
                  </div>
                </div>
                <div style="background: rgba(0, 0, 0, 0.4); padding: 24px; text-align: center; border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 11px; color: #94A3B8;">
                  <p style="margin: 0 0 10px 0; font-weight: 700; color: #CBD5E1;">Rabbitty Inc. — Red de Fidelización y Economía Bunz</p>
                  <p style="margin: 0 0 14px 0; color: #64748B;">¿Tienes dudas? Responde a este correo o habla con <strong style="color:#CBD5E1">Bunzy por WhatsApp</strong>.</p>
                  <div style="margin-bottom: 12px;">
                    <a href="${waChatUrl}" style="color: #25D366; text-decoration: none; margin: 0 10px; font-weight: 800;">WhatsApp Bunzy</a> ·
                    <a href="https://rabbitty.me" style="color: #F43F5E; text-decoration: none; margin: 0 10px; font-weight: 700;">Sitio Web</a> ·
                    <a href="${appDownloadUrl}" style="color: #F43F5E; text-decoration: none; margin: 0 10px; font-weight: 700;">Descargar App</a> ·
                    <a href="${adminLoginUrl}" style="color: #F43F5E; text-decoration: none; margin: 0 10px; font-weight: 700;">Portal Comercio</a>
                  </div>
                  <p style="margin: 0; color: #475569; font-size: 10px;">Recibiste este mensaje transaccional como comercio/usuario registrado en Rabbitty.</p>
                </div>
              </div>
            </body>
          </html>
        `;

        const emailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'Rabbitty Team <hola@rabbitty.me>',
            to: [email],
            subject: `🐰 Recibimos tu solicitud para ${businessName}`,
            html: emailHtml,
          }),
        });
        emailed = emailRes.ok;
      } catch (e) {
        console.error('[Landing Apply] Resend email send error:', e);
      }
    }

    const ok = persisted;
    if (!ok) {
      console.error('[Landing Apply] Solicitud NO registrada en DB', { negocio, email });
      return NextResponse.json(
        { ok: false, error: 'persist_failed' },
        { status: 500 },
      );
    }

    // Evento first-party del embudo para medición semanal (misma tabla que QR/wa).
    await logLandingEvent(
      req,
      `funnel:apply:${str(data.utm_source) || 'direct'}:${str(data.utm_medium) || 'none'}:${str(data.utm_campaign) || 'none'}:${nicheId || 'other'}:${geoSource}`,
    );

    // Seguimiento automatizado por WhatsApp (plantilla UTILITY `business_status`).
    // Si la plantilla aún no está aprobada o falta el secreto, no rompe la solicitud.
    let whatsappSent = false;
    const s2sSecret = process.env.WHATSAPP_S2S_SECRET;
    if (telefono && s2sSecret) {
      try {
        const appUrl = (
          process.env.RABBITTY_APP_URL ||
          process.env.NEXT_PUBLIC_APP_URL ||
          'https://app.rabbitty.me'
        ).replace(/\/+$/, '');
        const waRes = await fetch(`${appUrl}/api/whatsapp/template`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-whatsapp-secret': s2sSecret,
          },
          body: JSON.stringify({
            to: telefono,
            templateKey: 'business_status',
            params: [
              nombre || 'Emprendedor',
              negocio || 'Tu negocio',
              'recibida',
              'https://www.rabbitty.me/negocios',
            ],
          }),
          cache: 'no-store',
        });
        const waData = (await waRes.json().catch(() => null)) as
          | { success?: boolean; error?: string }
          | null;
        whatsappSent = Boolean(waData?.success);
        if (!whatsappSent) {
          console.warn('[Landing Apply] WhatsApp template no enviado:', waData?.error || waRes.status);
        }
      } catch (waErr) {
        console.warn('[Landing Apply] WhatsApp template error:', waErr);
      }
    }

    return NextResponse.json({
      ok,
      persisted,
      telegramSent,
      emailed,
      whatsappSent,
      existing: existedBefore,
      newBusinessId: newBusinessId || null,
    });
  } catch (error) {
    console.error('[Landing Apply] Internal Error:', error);
    return NextResponse.json({ ok: false, error: 'internal_error' }, { status: 500 });
  }
}

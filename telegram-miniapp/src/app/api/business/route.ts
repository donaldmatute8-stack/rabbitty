import { NextResponse } from 'next/server';
import { db } from '@/db';
import { users, ownedBusinesses, auditEntries, niches, merchantCapacityAccounts, merchantCapacityEvents } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { restaurantDb } from '@/db/restaurant';
import { restaurants, branches } from '@rabbitty/database-restaurant/schema';
import { parseTelegramUser, validateTelegramInitData } from '@/lib/telegramAuth';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { sendEcosystemNotification } from '@/lib/push/notify';
import { hashContract } from '@/lib/mcceContract';
import { resolveBunzMaxPct } from '@rabbitty/api/services/bunzControls';

const ADMIN_TELEGRAM_IDS = (process.env.ADMIN_TELEGRAM_IDS || '798431743').split(',');
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

export async function PATCH(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await req.json();
    const {
      rewardPercentage,
      businessId,
      name,
      description,
      address,
      category,
      logoUrl,
      creditLimit,
      creditUsed,
      bunzBalance,
      resetLowIncentiveAlert,
      activeDays,
      startTime,
      endTime,
      timezone,
    } = body;

    const ownerId = caller.id;

    // ── Tesorería: NUNCA editable desde el tenant ────────────────────────
    // Los saldos/límites se ajustan solo en God con aprobación, motivo y
    // asiento de ledger. Antes un rol ADMIN podía escribirlos directo.
    if (creditLimit !== undefined || creditUsed !== undefined || bunzBalance !== undefined) {
      return NextResponse.json(
        {
          error:
            "Los saldos y límites de Bunz no se editan desde la app. Se ajustan en God con aprobación y auditoría.",
        },
        { status: 403 },
      );
    }

    // Verify ownership
    let business = null;
    if (businessId) {
      business = await db.query.ownedBusinesses.findFirst({
        where: eq(ownedBusinesses.id, businessId),
      });
      if (business && business.ownerId !== ownerId && caller.role !== 'ADMIN') {
        return NextResponse.json({ error: 'No autorizado para editar este negocio' }, { status: 403 });
      }
    } else {
      business = await db.query.ownedBusinesses.findFirst({
        where: eq(ownedBusinesses.ownerId, ownerId),
      });
    }

    const whereClause = businessId
      ? eq(ownedBusinesses.id, businessId)
      : eq(ownedBusinesses.ownerId, ownerId);

    const updateFields: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (rewardPercentage !== undefined) {
      const rate = parseInt(rewardPercentage);
      const maxPct = resolveBunzMaxPct();
      if (!Number.isFinite(rate) || rate <= 0 || (maxPct != null && rate > maxPct)) {
        return NextResponse.json(
          { error: maxPct != null ? `La tasa de recompensa no puede superar el ${maxPct}%.` : 'Tasa de recompensa inválida.' },
          { status: 400 },
        );
      }
      updateFields.rewardPercentage = rate;
    }
    if (name !== undefined) {
      const nextName = String(name).trim();
      if (nextName.length < 2 || nextName.length > 80) {
        return NextResponse.json({ error: 'El nombre debe tener entre 2 y 80 caracteres.' }, { status: 400 });
      }
      updateFields.name = nextName;
    }
    if (description !== undefined) updateFields.description = String(description).trim().slice(0, 500);
    if (address !== undefined) updateFields.address = String(address).trim().slice(0, 300);
    if (category !== undefined) updateFields.category = String(category).trim().slice(0, 60);

    // Horario de atención: días ISO 1=Lun … 7=Dom (se acepta 0=Dom como legacy).
    if (activeDays !== undefined) {
      let parsedDays: unknown = activeDays;
      if (typeof activeDays === 'string') {
        try { parsedDays = JSON.parse(activeDays); } catch { parsedDays = null; }
      }
      if (!Array.isArray(parsedDays)) {
        return NextResponse.json({ error: 'Días de atención inválidos.' }, { status: 400 });
      }
      const days = Array.from(
        new Set(
          parsedDays
            .map((d) => Number(d))
            .map((d) => (d === 0 ? 7 : d))
            .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7),
        ),
      ).sort((a, b) => a - b);
      if (days.length === 0) {
        return NextResponse.json({ error: 'Elige al menos un día de atención.' }, { status: 400 });
      }
      updateFields.activeDays = JSON.stringify(days);
    }
    const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (startTime !== undefined) {
      const value = String(startTime).trim();
      if (!hhmm.test(value)) return NextResponse.json({ error: 'Hora de apertura inválida (HH:MM).' }, { status: 400 });
      updateFields.startTime = value;
    }
    if (endTime !== undefined) {
      const value = String(endTime).trim();
      if (!hhmm.test(value)) return NextResponse.json({ error: 'Hora de cierre inválida (HH:MM).' }, { status: 400 });
      updateFields.endTime = value;
    }
    if (timezone !== undefined && String(timezone).trim()) {
      const tz = String(timezone).trim();
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });
      } catch {
        return NextResponse.json({ error: 'Zona horaria inválida.' }, { status: 400 });
      }
      updateFields.timezone = tz;
    }
    if (body.niche !== undefined) {
      const nextNiche = String(body.niche || '').trim();
      if (nextNiche) {
        const [validNiche] = await db
          .select({ id: niches.id })
          .from(niches)
          .where(eq(niches.id, nextNiche))
          .limit(1);
        if (validNiche) updateFields.niche = nextNiche;
      }
    }
    if (logoUrl !== undefined) updateFields.logoUrl = String(logoUrl).trim();

    // El reset de la alerta de inventario bajo sigue permitido; no toca saldos.
    if (resetLowIncentiveAlert === true && business) {
      let vData: Record<string, unknown> = {};
      try {
        if (business.verificationData) {
          vData = JSON.parse(business.verificationData);
        }
      } catch {}

      if ('lastLowIncentiveAlertAt' in vData) {
        delete vData.lastLowIncentiveAlertAt;
        updateFields.verificationData = JSON.stringify(vData);
      }
    }

    const [updated] = await db.update(ownedBusinesses)
      .set(updateFields)
      .where(whereClause)
      .returning();

    if (!updated) {
      return NextResponse.json({ error: 'Business not found' }, { status: 404 });
    }

    // ── FUENTE ÚNICA DE LA VERDAD ──
    // Espejar la tasa de recompensa hacia restaurants.defaultRewardRate para que
    // el admin /loyalty, el legado del POS y la app móvil siempre muestren el mismo %.
    if (rewardPercentage !== undefined) {
      try {
        const rate = parseInt(rewardPercentage);
        if (Number.isFinite(rate) && rate > 0) {
          await restaurantDb
            .update(restaurants)
            .set({ defaultRewardRate: rate, updatedAt: new Date() })
            .where(eq(restaurants.businessId, updated.id));
        }
      } catch (syncErr) {
        console.warn("[BUSINESS_SYNC] Error espejando defaultRewardRate en restaurants:", syncErr);
      }
    }

    return NextResponse.json({ success: true, business: updated, rewardPercentage: updated.rewardPercentage });
  } catch (error) {
    console.error('Business API PATCH Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    if (!caller) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    // ?all=1 → todos los negocios del dueño (selector de soporte multi-negocio).
    if (new URL(req.url).searchParams.get('all') === '1') {
      const businesses = await db.query.ownedBusinesses.findMany({
        where: eq(ownedBusinesses.ownerId, caller.id),
      });
      return NextResponse.json({ success: true, businesses, business: businesses[0] ?? null });
    }

    const business = await db.query.ownedBusinesses.findFirst({
      where: eq(ownedBusinesses.ownerId, caller.id)
    });

    // Auto-asignar scanCode del RabbittyCode del negocio (igual que usuarios en /api/rabbitty-code/mine)
    if (business && !business.scanCode) {
      const [userCodes, bizCodes] = await Promise.all([
        db.select({ c: users.scanCode }).from(users),
        db.select({ c: ownedBusinesses.scanCode }).from(ownedBusinesses),
      ]);
      const used = new Set([...userCodes, ...bizCodes].map((r) => r.c).filter(Boolean) as number[]);
      // Degenerate = barras ambiguas (todo el mismo nivel) — mismo criterio del codec
      const degenerate = (n: number) => {
        let hasLow = false, hasMid = false, hasHigh = false;
        for (let i = 0; i < 13; i++) {
          const d = Math.floor(n / Math.pow(3, i)) % 3;
          if (d === 0) hasLow = true;
          else if (d === 1) hasMid = true;
          else hasHigh = true;
        }
        return !(hasLow && hasMid && hasHigh);
      };
      let code = 100000 + Math.floor(Math.random() * 431441);
      for (let tries = 0; tries < 50 && (used.has(code) || degenerate(code)); tries++) {
        code = 100000 + Math.floor(Math.random() * 431441);
      }
      await db.update(ownedBusinesses).set({ scanCode: code }).where(eq(ownedBusinesses.id, business.id));
      business.scanCode = code;
    }

    const maxRewardPct = resolveBunzMaxPct() ?? 50;
    return NextResponse.json({
      success: true,
      business: business ? { ...business, rewardCapPct: maxRewardPct } : business,
    });
  } catch (error) {
    console.error('Business API GET Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}


/** Slug ASCII único (validado server-side): minúsculas, a-z0-9 y guiones. */
const RESERVED_SLUGS = new Set(['api','admin','app','mail','smtp','ftp','www','impresos','scan','download','privacy','terms','affiliate','kiosk-confirm','pay','qr','login','register','settings','profile','wallet','support','help','docs','blog','status','rabbitty']);
function slugifyName(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'negocio';
}
async function buildUniqueSlug(name: string): Promise<string> {
  const base = slugifyName(name);
  let candidate = RESERVED_SLUGS.has(base) ? `${base}-mx` : base;
  for (let n = 2; n <= 50; n++) {
    const [taken] = await db.select({ id: ownedBusinesses.id }).from(ownedBusinesses).where(eq(ownedBusinesses.slug, candidate)).limit(1);
    if (!taken) return candidate;
    candidate = `${base}-${n}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function POST(req: Request) {
  try {
    const caller = await getAuthenticatedUser(req);
    const body = await req.json();
    const { 
      name, description, category, address, 
      rewardPercentage, gallery, activeDays, startTime, endTime, initData,
      googleClaimed, package: selectedPackage, creditLimit,
      lat: manualLat,
      lng: manualLng,
      contractSignature,
    } = body;

    // Resolve owner: prefer authenticated caller, fall back to Telegram initData.
    let owner = null;

    if (caller) {
      owner = await db.query.users.findFirst({ where: eq(users.id, caller.id) });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!owner && initData && botToken && validateTelegramInitData(initData, botToken)) {
      const tUser = parseTelegramUser(initData);
      if (tUser && tUser.id) {
        owner = await db.query.users.findFirst({
          where: eq(users.telegramId, tUser.id.toString())
        });
      }
    }

    if (!owner) {
      return NextResponse.json({ error: 'Missing authentication' }, { status: 401 });
    }

    // MCCE: el hash debe corresponder al texto exacto que aceptó el afiliado.
    if (contractSignature?.contractText && contractSignature?.contractHash) {
      const expected = await hashContract(String(contractSignature.contractText));
      if (expected !== String(contractSignature.contractHash)) {
        return NextResponse.json(
          { error: 'CONTRACT_HASH_MISMATCH', message: 'El contrato cambió después de la firma.' },
          { status: 400 }
        );
      }
    }

    const lat = manualLat ?? (19.4326 + (Math.random() - 0.5) * 0.05);
    const lng = manualLng ?? (-99.1332 + (Math.random() - 0.5) * 0.05);

    const parsedReward = Math.max(10, parseInt(rewardPercentage) || 30);
    let rarity = "common";
    if (parsedReward >= 15) rarity = "legendary";
    else if (parsedReward >= 10) rarity = "epic";
    else if (parsedReward >= 5) rarity = "rare";

    const isGoogleVerified = googleClaimed === true;

    const parsedCredit = parseInt(creditLimit) || 0;

    const requestIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      null;
    const requestUserAgent = req.headers.get('user-agent') || null;
    const combinedVerificationData = {
      ...(isGoogleVerified ? { verified: true, claimedAt: new Date().toISOString() } : {}),
      ...(contractSignature
        ? {
            contractSignature: {
              ...contractSignature,
              ip: requestIp,
              userAgent: requestUserAgent,
            },
          }
        : {}),
    };

    const slug = await buildUniqueSlug(name);
    // ── Paso 0: nicho ──
    // El nicho define módulos del POS (mesas, cocina, citas…). Si el cliente no
    // lo manda, se deriva de la categoría; si tampoco, 'other'.
    let niche = typeof body.niche === 'string' ? body.niche.trim() : '';
    if (niche) {
      const [valid] = await db
        .select({ id: niches.id })
        .from(niches)
        .where(eq(niches.id, niche))
        .limit(1);
      if (!valid) niche = '';
    }
    if (!niche) {
      // Derivación conservadora por categoría. OJO: el orden importa.
      // Antes "barbería" caía en 'bar' y "restaurante" en 'barbershop' por el
      // includes('est'); ahora se usan patrones específicos.
      const cat = String(category || '').toLowerCase();
      const rules: Array<[RegExp, string]> = [
        [/caf|coffee/, 'cafe'],
        [/barber|est[eé]tic|spa|sal[oó]n/, 'barbershop'],
        [/pizz/, 'pizza'],
        [/taco|antojit|mexic/, 'tacos'],
        [/panader|pasteler|postre|bakery/, 'bakery'],
        [/bar|cantina|mixolog|taproom/, 'bar'],
        [/fit|gym|gimnasio|crossfit/, 'fitness'],
        [/restaurant|restaurante|bistr/, 'restaurant'],
        [/tienda|retail|boutique|ropa/, 'retail'],
        [/servic|salud|cl[ií]nic|consultor/, 'services'],
      ];
      niche = rules.find(([re]) => re.test(cat))?.[1] ?? 'other';
    }

    const [business] = await db.insert(ownedBusinesses).values({
      ownerId: owner.id,
      name,
      slug,
      description,
      category,
      niche,
      // El alta desde la miniapp ya ES el onboarding: no se repite en el admin.
      onboardingCompletedAt: new Date(),
      address,
      lat,
      lng,
      rewardPercentage: parsedReward,
      rarity,
      package: selectedPackage || null,
      creditLimit: parsedCredit,
      creditUsed: 0,
      activeDays: JSON.stringify(activeDays || [1,2,3,4,5,6,7]),
      startTime: startTime || "00:00",
      endTime: endTime || "23:59",
      gallery: JSON.stringify(gallery || []),
      logoUrl: gallery && gallery.length > 0 ? gallery[0] : null,
      status: isGoogleVerified ? "APPROVED" : "PENDING",
      verificationMethod: isGoogleVerified ? "google" : (contractSignature ? "digital_contract" : null),
      verificationData: Object.keys(combinedVerificationData).length > 0 ? JSON.stringify(combinedVerificationData) : null
    }).returning();

    if (contractSignature) {
      await db.insert(auditEntries).values({
        userId: owner.id,
        action: 'AFFILIATE_CONTRACT_SIGNED',
        resource: 'ownedBusinesses',
        resourceId: business.id,
        details: JSON.stringify({
          businessName: name,
          category,
          package: selectedPackage || 'none',
          creditLimit: parsedCredit,
          contractVersion: contractSignature?.contractVersion,
          contractStatus: contractSignature?.contractStatus,
          contractHash: contractSignature?.contractHash,
          signatureMethod: contractSignature?.signatureMethod,
          signedBy: contractSignature?.signedBy,
          ip: requestIp,
          userAgent: requestUserAgent,
          offer: contractSignature?.offer,
        }),
      });

      // MCCE: la oferta queda registrada como propuesta, no como capacidad activa.
      const offer = contractSignature?.offer;
      if (offer) {
        try {
          await db.insert(merchantCapacityAccounts).values({
            affiliateId: business.id,
            status: 'PROPOSED',
            authorizedTotal: Number(offer.totalCapacity) || 0,
            promoAuthorized: Number(offer.promoCapacity) || 0,
            creditAuthorized: Number(offer.creditCapacity) || 0,
            provisioned: 0,
            generated: 0,
            committed: 0,
            available: 0,
            creditOutstanding: 0,
            sandbox: false,
            notes: 'Oferta de onboarding; sujeta a autorización',
          }).onConflictDoNothing();

          await db.insert(merchantCapacityEvents).values({
            id: `mce-proposal-${business.id}`,
            affiliateId: business.id,
            type: 'CAPACITY_PROPOSED',
            actor: owner.id,
            amount: Number(offer.totalCapacity) || 0,
            metadata: {
              offer,
              contractVersion: contractSignature.contractVersion,
              contractHash: contractSignature.contractHash,
              signatureMethod: contractSignature.signatureMethod,
            },
          }).onConflictDoNothing();
        } catch (mcceError) {
          console.warn('[MCCE] no se pudo registrar la oferta del onboarding', mcceError);
        }
      }
    }

    // ── Si el alta nace APROBADA (Google verificado), provisionar tenancy ──
    // restaurante + sucursal para que el negocio pueda entrar al admin y al POS.
    if (isGoogleVerified) {
      try {
        const [existingRest] = await restaurantDb
          .select({ id: restaurants.id })
          .from(restaurants)
          .where(eq(restaurants.businessId, business.id))
          .limit(1);

        if (!existingRest) {
          const [rest] = await restaurantDb
            .insert(restaurants)
            .values({
              name: business.name,
              businessId: business.id,
              slug: business.slug || `biz-${business.id.replace(/-/g, '').slice(0, 10)}`,
              defaultRewardRate: business.rewardPercentage ?? 10,
            })
            .returning({ id: restaurants.id });

          if (rest) {
            await restaurantDb.insert(branches).values({
              name: `Sucursal ${business.name}`,
              restaurantId: rest.id,
              address: business.address || business.name,
              lat: business.lat ?? 0,
              lng: business.lng ?? 0,
              isActive: true,
            });
          }
        }
      } catch (provisionError) {
        console.warn('[BUSINESS_PROVISION] no se pudo crear restaurante/sucursal:', provisionError);
      }
    }

    // Notificación Push & in-app al dueño del negocio
    if (owner?.id) {
      await sendEcosystemNotification({
        userId: owner.id,
        title: isGoogleVerified ? '🎉 ¡Tu Negocio está Aprobado en Rabbitty!' : '⏳ Registro de Negocio Recibido',
        message: isGoogleVerified
          ? `¡Felicitaciones! "${name}" ya está activo en Rabbitty y visible en el mapa para miles de usuarios.`
          : `Hemos recibido el registro de "${name}". Tu perfil está en revisión y pronto estará activo en el feed.`,
        type: 'AFFILIATE',
        pushData: { businessId: business.id, status: business.status },
        threadId: 'business_status',
      });
    }

    if (TELEGRAM_BOT_TOKEN) {
      for (const adminId of ADMIN_TELEGRAM_IDS) {
        try {
          const payload: {
            chat_id: string;
            text: string;
            parse_mode: string;
            disable_web_page_preview: boolean;
            reply_markup?: {
              inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
            };
          } = {
            chat_id: adminId.trim(),
            text: `🆕 *Nuevo negocio registrado*\n\n*${name}*\n${category} — ${address}\nPaquete: ${selectedPackage || 'Sin paquete'} (${parsedCredit.toLocaleString()} Bunz)\nReward: ${parsedReward}%\nDueño: ${owner.firstName || '?'} (@${owner.username || '?'})\n\nEstado: ${isGoogleVerified ? '✅ Aprobado (Google)' : '⏳ Pendiente de verificación'}`,
            parse_mode: 'Markdown',
            disable_web_page_preview: true,
          };

          if (!isGoogleVerified) {
            payload.reply_markup = {
              inline_keyboard: [
                [
                  { text: "✅ Aprobar Negocio", callback_data: `approve_biz_${business.id}` },
                  { text: "❌ Rechazar", callback_data: `reject_biz_${business.id}` },
                ]
              ]
            };
          }

          await fetch(
            `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }
          );
        } catch {}
      }
    }

    return NextResponse.json({ success: true, business });
  } catch (error) {
    console.error('Business API POST Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

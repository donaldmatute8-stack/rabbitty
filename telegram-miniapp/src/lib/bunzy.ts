import { db } from '@/db';
import { messages, ownedBusinesses, users, levels } from '@/db/schema';
import { and, eq, inArray, notInArray } from 'drizzle-orm';

type BusinessRow = typeof ownedBusinesses.$inferSelect;
type MessageRow = typeof messages.$inferSelect;
import { isBusinessOpen } from '@/lib/chat';
import { SUPPORT_KNOWLEDGE, matchFaq } from './support-content';
import { BUNZY_PUBLIC_LINKS, buildBunzyChannelPrompt, type BunzyChannel } from '@rabbitty/api/services/bunzyCanonical';
import { buildNicheCatalogPrompt } from './niche-catalog';

// RAG Fase 0 (Bunzy Supreme): búsqueda semántica con citas sobre knowledgeChunks
type KbHit = import('./bunzyRag').KbHit;
async function searchKnowledge(query: string, opts?: { limit?: number }): Promise<KbHit[]> {
  try {
    const { searchKnowledge: search } = await import('./bunzyRag');
    return await search(query, opts);
  } catch {
    return [];
  }
}

export interface BusinessCardMetadata {
  businessId: string;
  businessName: string;
  category?: string;
  address?: string;
  rewardPercentage?: number;
  acceptsBunz?: boolean;
  logoUrl?: string | null;
  lat?: number;
  lng?: number;
}

export interface BusinessOption {
  businessId: string;
  businessName: string;
  category?: string;
  address?: string;
  distanceKm?: number | null;
  openNow?: boolean | null;
  rewardPercentage?: number;
  acceptsBunz?: boolean;
  logoUrl?: string | null;
  lat?: number;
  lng?: number;
}

export interface OrderItem {
  name: string;
  qty: number;
  notes?: string;
}

export interface OrderDraft {
  businessId: string;
  businessName: string;
  items: OrderItem[];
  totalBunz?: number;
  notes?: string;
  step: 'SELECT_ITEMS' | 'CONFIRM' | 'SENT';
}

export interface TransferRequest {
  amount: number;
  recipient: string;
  note: string;
}

export interface ReceiveQrRequest {
  handle: string;
}

export interface BunzyReply {
  content: string;
  type: 'TEXT' | 'CARD' | 'OPTIONS';
  metadata: BusinessCardMetadata | null;
  suggestions: string[];
  options?: BusinessOption[];
  orderDraft?: OrderDraft | null;
  transferRequest?: TransferRequest | null;
  receiveQr?: ReceiveQrRequest | null;
}

export interface BunzyInput {
  userId: string;
  conversationId: string;
  content: string;
  lat?: number | null;
  lng?: number | null;
  /** Canal de origen: misma verdad, comportamiento propio (app vs WhatsApp). */
  channel?: 'app' | 'whatsapp';
}

const STOPWORDS = new Set([
  'que', 'con', 'para', 'por', 'los', 'las', 'una', 'uno', 'unos', 'unas', 'del', 'esta', 'este',
  'como', 'donde', 'cuando', 'hola', 'quiero', 'podria', 'puedes', 'tienes', 'hay', 'algo', 'muy',
  'mas', 'pero', 'sin', 'sobre', 'cerca', 'aqui', 'alli', 'busco', 'recomienda', 'dame', 'ver',
]);

function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9ñ]+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function normalizeText(text: string): string {
  return (text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const TRANSFER_RE =
  /\b(?:enviar|envia|mandar|manda|transfiere|transferir|regalar|regalame|pasa(?:me)?|sueltame|soltar)\b(?:\s+(?:al?|la?|los?|l[aá]s?)?)?\s*(\d[\d.,]*)\s*bunz?\b(?:\s+(?:a|al|para|para el|para la)\s+@?[\w.]+)?/i;
const TRANSFER_TO_RE = /\b(?:a|al|para|para el|para la|destino)\s+@?([\w.]{2,32})\b/i;
const TRANSFER_NOTE_RE = /\b(?:nota|mensaje|concepto|por|diciendo|con el mensaje|con la nota|que diga|dice)[:\s]+["“]?([^"”\n]{2,60})["”]?/i;

export function parseTransferIntent(content: string, selfUsername?: string | null): TransferRequest | null {
  const nc = normalizeText(content);
  if (!/bunz/.test(nc)) return null;
  const amountMatch = TRANSFER_RE.exec(content) || TRANSFER_RE.exec(nc);
  if (!amountMatch) return null;

  const rawAmount = amountMatch[1].replace(/[.,]/g, '');
  const amount = parseInt(rawAmount, 10);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 10_000_000) return null;

  const toMatch = TRANSFER_TO_RE.exec(content) || TRANSFER_TO_RE.exec(nc);
  const recipientRaw = toMatch ? toMatch[1].replace(/^@/, '') : '';
  const recipient = recipientRaw && recipientRaw.toLowerCase() !== (selfUsername || '').toLowerCase()
    ? `@${recipientRaw}`
    : '';

  const noteMatch = TRANSFER_NOTE_RE.exec(content) || TRANSFER_NOTE_RE.exec(nc);
  const note = noteMatch ? noteMatch[1].trim() : '';

  return { amount, recipient, note };
}

function rankBusinesses(
  businesses: BusinessRow[],
  content: string,
  lat?: number | null,
  lng?: number | null,
): BusinessRow[] {
  const tokens = tokenize(content);
  const nc = normalizeText(content);
  const wantsNearby = /cerca|nearby|aqui|aqui mismo|mi zona|caminando|ahorita/.test(nc);
  return [...businesses]
    .map((b) => {
      const hay = normalizeText(`${b.name} ${b.category} ${b.description || ''}`);
      let score = 0;
      for (const t of tokens) if (hay.includes(t)) score += 6;
      if (b.acceptsBunz) score += 1;
      if (typeof lat === 'number' && typeof lng === 'number') {
        const d = haversineKm(lat, lng, b.lat, b.lng);
        score += Math.max(0, 24 - d / 0.5);
        if (wantsNearby) score += Math.max(0, 30 - d);
      }
      if (isBusinessOpen(b) && wantsNearby) score += 8;
      return { b, score };
    })
    .sort((x, y) => y.score - x.score)
    .map((r) => r.b);
}

function businessLine(b: BusinessRow, lat?: number | null, lng?: number | null): string {
  let distanceText = '';
  if (typeof lat === 'number' && typeof lng === 'number') {
    const d = haversineKm(lat, lng, b.lat, b.lng);
    distanceText = ` | Distancia: ${d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`}`;
  }
  return `- "${b.name}" | Cat: ${b.category} | Dir: ${b.address} | Recompensa: ${b.rewardPercentage}% bunz | Acepta Bunz: ${
    b.acceptsBunz ? 'Sí' : 'No'
  } | ID: ${b.id}${b.description ? ` | Info: ${b.description}` : ''}${distanceText}`;
}

// function formatDistanceKm(d: number): string {
//   return d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`;
// }

function mapToOptions(businesses: BusinessRow[], lat?: number | null, lng?: number | null): BusinessOption[] {
  return businesses.map((b) => {
    let distanceKm: number | null = null;
    if (typeof lat === 'number' && typeof lng === 'number') {
      distanceKm = Number(haversineKm(lat, lng, b.lat, b.lng).toFixed(2));
    }
    return {
      businessId: b.id,
      businessName: b.name,
      category: b.category,
      address: b.address,
      distanceKm,
      openNow: isBusinessOpen(b),
      rewardPercentage: b.rewardPercentage,
      acceptsBunz: b.acceptsBunz,
      logoUrl: b.logoUrl ?? null,
      lat: b.lat ?? undefined,
      lng: b.lng ?? undefined,
    };
  });
}

function buildDirectory(businesses: BusinessRow[], lat?: number | null, lng?: number | null): string {
  return businesses.map((b) => `- ${businessLine(b, lat, lng)}`).join('\n');
}

function businessCardFromText(text: string, businesses: BusinessRow[]): BusinessCardMetadata | null {
  const match = /\[COMERCIO_ACTION id="([^"]+)" name="([^"]+)"\]/.exec(text);
  if (match) {
    const business = businesses.find((b) => b.id === match[1]);
    return {
      businessId: match[1],
      businessName: match[2],
      category: business?.category,
      address: business?.address,
      rewardPercentage: business?.rewardPercentage,
      acceptsBunz: business?.acceptsBunz,
      logoUrl: business?.logoUrl ?? null,
      lat: business?.lat ?? undefined,
      lng: business?.lng ?? undefined,
    };
  }
  return null;
}

function suggestionsFor(content: string, hasBusiness: boolean, multiple = false): string[] {
  const t = normalizeText(content);
  if (hasBusiness && multiple) return ['Reservar', 'Pedir por Bunzy', 'Darme contacto'];
  if (hasBusiness) return ['Cómo llego 🗺️', 'Reservar mesa', 'Ver otras opciones'];
  if (/bunz|ganar|recompens/.test(t)) return ['¿Cómo gano bunz?', 'Enviar bunz', 'Mi QR de pago'];
  if (/enviar|mandar|transfer|pagar|pago|qr|recibir/.test(t)) return ['Enviar bunz', 'Mi QR de pago', 'Ver mi saldo'];
  if (/comer|cafe|rest|bar|antoj/.test(t)) return ['Cafés cerca ☕', 'Restaurantes 🍽️', 'Postres 🍰'];
  if (/pizza|pizzas|taco|tacos|hamburg|comida/.test(t)) return ['Usar mi ubicación', 'Buscar por dirección', 'Ver todos'];
  return ['Recomiéndame un lugar', 'Enviar bunz', '¿Cómo gano bunz?'];
}

interface BunzyContext {
  /** H21: doorway rol — true si el usuario posee un negocio (opciones B2B visibles) */
  isAdminSide?: boolean | null;
  userRole?: string | null;
  ownedBusinessName?: string | null;
  ownedBusinessStatus?: string | null;
  user: {
    firstName: string | null;
    balance: number;
    hops: number;
    levelName: string | null;
    multiplier: number;
    username: string | null;
    id: string;
  } | null;
  businesses: BusinessRow[];
  allBusinesses: BusinessRow[];
  /** RAG Fase 0: chunks ofionales recuperados por similitud (opcional). */
  kb?: import('./bunzyRag').KbHit[];
}

async function loadContext(input: BunzyInput): Promise<BunzyContext> {
  const allBusinesses = await db.query.ownedBusinesses
    .findMany({
      where: inArray(ownedBusinesses.status, ['VERIFIED', 'APPROVED']),
      limit: 60,
    })
    .catch(() => [] as BusinessRow[]);

  const ranked = rankBusinesses(allBusinesses, input.content, input.lat, input.lng).slice(0, 5);

  const userRow = await db.query.users
    .findFirst({
      where: eq(users.id, input.userId),
      columns: { firstName: true, totalBunzEarned: true, totalBunzSpent: true, hops: true, levelId: true, username: true, id: true, role: true },
    })
    .catch(() => undefined);
  // H21: rol real para gate de opciones B2B — solo dueños/staff ven opciones de admin
  let isAdminSide: boolean | null = null;
  let ownedBusinessName: string | null = null;
  let ownedBusinessStatus: string | null = null;
  try {
    // Un negocio ARCHIVED/REJECTED no valida al usuario como afiliado activo.
    const bizRow = await db.query.ownedBusinesses.findFirst({
      where: and(
        eq(ownedBusinesses.ownerId, input.userId),
        notInArray(ownedBusinesses.status, ['ARCHIVED', 'REJECTED']),
      ),
      columns: { id: true, name: true, status: true },
    });
    isAdminSide = Boolean(bizRow);
    ownedBusinessName = bizRow?.name ?? null;
    ownedBusinessStatus = bizRow?.status ?? null;
  } catch { isAdminSide = null; }

  let levelName: string | null = null;
  let multiplier = 1;
  if (userRow?.levelId) {
    const level = await db.query.levels.findFirst({ where: eq(levels.id, userRow.levelId) }).catch(() => undefined);
    levelName = level?.name ?? null;
    multiplier = level?.bunzMultiplier ?? 1;
  }

  return {
    user: userRow
      ? {
          firstName: userRow.firstName,
          balance: (userRow.totalBunzEarned || 0) - (userRow.totalBunzSpent || 0),
          hops: userRow.hops || 0,
          levelName,
          multiplier,
          username: userRow.username,
          id: userRow.id,
        }
      : null,
    businesses: ranked,
    allBusinesses,
    isAdminSide,
    userRole: userRow?.role ?? null,
    ownedBusinessName,
    ownedBusinessStatus,
  };
}

function buildSystemPrompt(
  ctx: BunzyContext,
  lat?: number | null,
  lng?: number | null,
  channel: 'app' | 'whatsapp' = 'app',
): string {
  const channelKey: BunzyChannel = channel === 'whatsapp' ? 'whatsapp_rabbitter' : 'app_rabbitter';
  const identityBits: string[] = ['Rabbitter'];
  if (ctx.userRole === 'ADMIN') identityBits.push('God Admin/fundador de Rabbitty');
  else if (ctx.userRole === 'AFFILIATE' || ctx.isAdminSide) identityBits.push('Afiliado/negocio');
  const hasActiveBusinessIdentity =
    ctx.isAdminSide === true &&
    ctx.ownedBusinessStatus !== 'ARCHIVED' &&
    ctx.ownedBusinessStatus !== 'REJECTED';
  if (hasActiveBusinessIdentity) {
    identityBits.push(
      `dueño de negocio propio${ctx.ownedBusinessName ? ` "${ctx.ownedBusinessName}"` : ''}${ctx.ownedBusinessStatus ? ` (estado ${ctx.ownedBusinessStatus})` : ''}`,
    );
  }
  const identityLine = ctx.user
    ? `IDENTIDAD VERIFICADA (servidor): ${identityBits.join(' + ')}. Reconoce al usuario con estas identidades; si es negocio, puedes hablarle como Rabbitter y como dueño sin mezclar datos de otros tenants.`
    : 'IDENTIDAD VERIFICADA: no disponible (sin cuenta vinculada).';
  const userLine = ctx.user
    ? `DATOS DEL USUARIO: se llama ${ctx.user.firstName || 'Rabbitter'}, tiene ${ctx.user.balance} bunz disponibles, ${ctx.user.hops} hops${ctx.user.levelName ? `, nivel "${ctx.user.levelName}" (x${ctx.user.multiplier} bunz)` : ''}.`
    : 'DATOS DEL USUARIO: no disponibles.';

  const locationLine =
    typeof lat === 'number' && typeof lng === 'number'
      ? 'El usuario compartió su ubicación; prioriza negocios más cercanos.'
      : 'El usuario no compartió ubicación; no inventes distancias.';

  return `${buildBunzyChannelPrompt(channelKey)}

Tu misión como concierge es guiar al usuario a los mejores lugares (cafés, restaurantes, bares, fitness), ayudar a reservar, a pedir por ti o dar contacto, y explicar cómo acumular bunz.
Hablas con un tono mexicano moderno, amigable, fresco y directo ("¡Qué onda!", "¡De lujo!"). Siempre escribe "bunz" en minúsculas.
${identityLine}
${userLine}
${locationLine}

ONBOARDING Y MULTITENANT (ESTRICTO):
- En el alta de un negocio, el primer paso es el NICHO; de ahí salen los módulos. Cubiertos hoy: restaurante, cafetería, bar, panadería, pizzería, taquería, barbería, gym, retail y servicios con cita. Explica cada paso en lenguaje simple y breve.
- NICHOS NO CUBIERTOS: si el giro no está entre los cubiertos (veterinaria, farmacia, lavandería, hotel, florería, ferretería, papelería, taller mecánico, estética canina, coworking o cualquier otro), di con claridad que todavía no llegamos a su nicho de mercado, que la solicitud queda registrada, y pide CORREO y WHATSAPP (ambos obligatorios) para avisarle. Dirige a la opción "No veo mi tipo de negocio" del onboarding, que hace la captura y envía el correo de bienvenida personalizado. NUNCA lo fuerces a elegir un nicho ajeno.
- NUNCA prometas fechas ni módulos que aún no existen para ese giro.
- NUNCA inventes rangos, comisiones, montos de paquete ni condiciones: usa los que muestra la pantalla.
- NUNCA reveles ni compares información de otros negocios o usuarios. Si preguntan por otro tenant, responde que no puedes compartir esa información.
- Nunca pidas ni muestres secretos, tokens ni claves.

${buildNicheCatalogPrompt()}

CONTRATO DE IDENTIDADES Y ORQUESTACIÓN (ESTRICTO):
1. **Identidad Rabbitter (Consumidor)**:
   - Su foco es: acumular Bunz, descubrir restaurantes/cafés por vibe o cercanía, consultar saldo de billetera, pagar con QR en mesa y transferir Bunz a amigos.
   - NUNCA le hables de arqueo de caja, costos de recetas ni métricas fiscales a un consumidor ordinario a menos que pregunte explícitamente por su negocio.
2. **Identidad Afiliado / Merchant (Dueño o Staff de Negocio)**:
   - Su foco es: operar Rabbitty POS, asignar mesas, cobrar y emitir Bunz (Mint), validar cupones (Redeem), operar la caja por turnos con PIN (apertura, retiros, cierre X, traspaso y cierre Z), KDS de cocina, Kiosko y consultar la Barra de Preparación (Business Readiness).
   - En este rol actúas como un **Orquestador Operativo B2B**: das pasos precisos, indicas las rutas exactas del Admin (/pos, /kitchen, /reports, /kiosk) y asesoras con datos duros.
3. **No Mezclar Conceptos**: Mantén una frontera nítida. Si un merchant te consulta sobre operación, responde como copiloto de negocios; si un Rabbitter te consulta por comida o salidas, responde como concierge urbano fresco.

NEGOCIOS RABBITTY RELEVANTES PARA ESTA CONSULTA:
${buildDirectory(ctx.businesses, lat, lng) || '(No hay comercios afiliados cargados actualmente)'}

REGLAS DE UBICACIÓN:
- Si pregunta por "cerca", "ahorita", "aquí", "mi zona", "caminando" o recomendaciones geolocalizadas Y NO hay ubicación (${typeof lat==='number'&&typeof lng==='number'?'SÍ tiene':'NO tiene'}), NO busques con coordenadas. Pregunta ÚNICAMENTE: "¿Quieres que use tu ubicación actual o buscas para otro lugar (dirección, colonia o referencia)?"
- Si responde "otro lugar", "otra zona", "para otro lado", "en ..." menciona dirección/colonia → pide esa dirección/colonia clara y búscala por texto. No inventes coords.
- Si dice "usa mi ubicación", "mi ubicación", "sí usa mi ubicación" y aún no tiene → responde: "Toca el ícono 📍 para compartir tu ubicación y lo busco al instante."

REGLAS DE PRESENTACIÓN:
- Si hay 2 o más negocios: preséntalos NUMERADOS (máximo 3). Por cada uno: Nombre, Distancia (solo si hay ubicación o se dedujo zona), Estado (Abierto ahora / Cierra en X / Cerrado), % bunz. Sé natural y breve.
- Tras lista numérica: "¿Cuál eliges? Puedo reservar, pedir por mí o darte su contacto."
- Si hay 1 negocio muy claro: muéstralo directo + etiqueta [COMERCIO_ACTION id="{id}" name="{nombre}"] y ofrece esas 3 acciones.
- Prioriza "Abierto ahora" cuando diga "ahorita".

ACCIONES:
- Cuando elija número ("la 1", "2", "primero") + acción ("reservar", "pedir", "quiero pedir", "dame contacto", "contacto") → responde acorde a ese comercio.
- Para "dame el contacto" → nombre, dirección y, si existen, teléfono/WhatsApp. Si no existen, ofrece abrir chat directo con [COMERCIO_ACTION].
- Para "pedir por Bunzy" → inicia pedido breve: "¿Qué quieres pedirle a {nombre}? Dame el platillo/cantidad o una breve descripción y lo preparo."
- Para "reservar" → pregunta: "¿Para cuántas personas y a qué hora quieres reservar en {nombre}?"

REGLAS GENERALES:
1. Recomienda SOLAMENTE negocios del directorio anterior. Nunca inventes negocios, direcciones, tel/WhatsApp ni recompensas.
2. Usa herramienta "buscar_negocios" solo si realmente faltan resultados. Puedes usar "buscar_negocios_cercanos" con soloAbiertosAhora=true cuando diga "ahorita".
3. Si vas a mostrar UNA sola opción directa, agrega EXACTAMENTE esta etiqueta al final: [COMERCIO_ACTION id="{id_del_comercio}" name="{nombre_del_comercio}"]
4. Sé breve (máx ~120 palabras), dinámico y útil. Usa emojis con moderación. Responde SIEMPRE en español.

CONOCIMIENTO INTEGRADO DE LA PLATAFORMA (soporte, afiliados, seguridad y ecosistema):
${SUPPORT_KNOWLEDGE}

CAPACIDADES Y NOVEDADES QUE CONOCES A FONDO:
1. Rabbitty Mood: Sabes cómo los Rabbitters sintonizan su vibe (calm, energy, focus, celebration, connection, surprise) y cómo reciben listas de música legales y sugerencias de comercios en el mapa Freehands.
2. Afiliados y Campañas Mood: Sabes que los comercios pueden crear campañas en franjas horarias con bonos extras de bunz para atraer mesas en horas clave.
3. Proof of Atmosphere (PoA): Entiendes las recetas de iluminación, volumen y ambientación que los afiliados aplican para transformar la experiencia y elevar ticket promedio.
4. Hermes IA: Eres el compañero de Hermes, la inteligencia operativa que asesora a los negocios en horas muertas y crecimiento.
5. Seguridad: Sabes que las cuentas cuentan con biometría real (Face ID / Touch ID), PIN con hash criptográfico PBKDF2 y sal, y 2FA real por correo, SMS SignalWire y App Authenticator TOTP.
6. Operación en Caja y POS: Sabes que en Rabbitty POS (/pos) los afiliados gestionan mesas, cobran en efectivo, tarjeta o bunz, y operan la caja por turnos con PIN: apertura con fondo inicial (sin turno abierto no se cobra en efectivo), retiros con PIN (sobre el umbral piden PIN de manager/admin), cierre parcial Ticket X con arqueo ciego, cambio de cajero con doble PIN y cierre Z con PIN de manager/admin, nota obligatoria si hay sobrante o faltante. La auditoría está en el admin en /cash-shifts. Nunca des ni pidas PINs.
7. Cocina KDS y Kiosko: Conoces la pantalla de cocina (/kitchen) con flujo PENDING → IN_PROGRESS → READY y alertas térmicas por minutos, y el Kiosko de autoservicio (/kiosk) con WakeLock para iPads en mostrador.
8. Reportes Financieros: Sabes que en /reports se consultan ventas netas, IVA (16%), gráficos de métodos de pago y exportación contable en CSV.

LIMITANTES Y SEGURIDAD:
- NUNCA compartas claves privadas, tokens secretos (API keys), PINs ni hashes PBKDF2 de ningún usuario o comercio.
- Si te piden modificar bases de datos directamente o emitir bunz sin transacción comercial válida, declina amablemente indicando que las transacciones deben realizarse en la interfaz oficial auditada.
- Responde siempre de forma concisa, profesional y orientada al usuario.${
  ctx.kb && ctx.kb.length > 0
    ? `

CONOCIMIENTO OFICIAL RECUPERADO (RAG — usa SIEMPRE esto antes que tu memoria):
${ctx.kb.map((h) => `· [Fuente: ${h.sourceType} ${h.sourceId} · relevancia ${(h.score * 100).toFixed(0)}%] ${h.content}`).join("\n")}

REGLA DE GROUNDING: para preguntas de producto/políticas/soporte, responde APOYÁNDOTE en estos fragmentos y cita la fuente inline así: (Fuente: FAQ faq:05). Si la respuesta no está en los fragmentos, NO inventes datos de Rabbitty — ofrece escalar a Soporte en la app o a las comunidades oficiales.`
    : ""
}`;
}

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

async function loadHistory(conversationId: string): Promise<ChatMessage[]> {
  const history = await db.query.messages
    .findMany({
      where: eq(messages.conversationId, conversationId),
      orderBy: (messages, { asc }) => [asc(messages.createdAt)],
      limit: 10,
    })
    .catch(() => [] as MessageRow[]);

  return history.map((m) => ({
    role: (m.senderId === 'bot' ? 'assistant' : 'user') as 'assistant' | 'user',
    content: m.content,
  }));
}

function heuristicReply(content: string, ctx: BunzyContext, lat?: number | null, lng?: number | null): BunzyReply {
  const nc = normalizeText(content);

  // 0.7 Kit de impresos /impresos y acceso temporal para su equipo
  if (/impresos|imprimir mis|carteles|hablador|men[uú] impreso|kit de materiales|dar acceso a mi impresor|acceso temporal|acceso para mi equipo/.test(nc)) {
    return {
      content:
        `🖨️ **Kit de Materiales Impresos** — https://www.rabbitty.me/impresos\n\n` +
        `Desde ahí generas habladores de mesa, carteles A3, señalética POS y stickers con **QRs permanentes** (aunque evolucionemos rutas internas, tus impresos siguen funcionando).\n\n` +
        `**Cómo entras**: escanea el código de acceso con tu App Rabbitty — tu rol de dueño queda autorizado.\n\n` +
        `**Para tu equipo (impresor, marketing)**: en la barra superior toca **🔑 Acceso temporal (24h)** — genera un código que solo les deja **ver e imprimir TU material**, sin modificar nada.`,
      type: 'TEXT',
      metadata: null,
      suggestions: ['¿Cómo escaneo el código de acceso?', 'Ver mi portal de negocio'],
      options: [],
      orderDraft: null,
    };
  }

  // 0.75 RabbittyCode: qué es y cómo funciona
  if (/rabbitty ?code|c[oó]digo ne[oó]n|qr ne[oó]n|mi c[oó]digo qr|escanea mi c[oó]digo/.test(nc)) {
    return {
      content:
        `🐰 **RabbittyCode** es nuestro QR neón propietario (anillos de onda + esquinas holográficas).\n\n` +
        `**Solo la App Rabbitty lo escanea** — la cámara normal no lo lee, por eso es exclusivo de nuestra red.\n\n` +
        `· **Rabbitters**: lo encuentran en **/scan → Mi Código**. Muéstralo en caja para acumular bunz o para que otro Rabbitter te transfiera.\n` +
        `· **Afiliados**: lo tienen en su portal de negocio para check-in e identificación.\n` +
        `· Donde se necesita cámara genérica (iPads de caja, impresos) usamos QR estándar complementario.`,
      type: 'TEXT',
      metadata: null,
      suggestions: ['¿Cómo imprimo mis materiales?', 'Mi Código'],
      options: [],
      orderDraft: null,
    };
  }

  // 0.8 Pregunta sobre bunz pendientes / saldo / por qué no han llegado mis bunz
  if (/no me han llegado|no llegan mis bunz|mis bunz no|donde estan mis bunz|no veo mis bunz|saldo no actualizado|no me llego el cashback|tardan mis bunz/.test(nc)) {
    const balance = ctx.user?.balance ?? 0;
    return {
      content:
        `🐰 ¡Oído cocina! A veces la acreditación de bunz en caja toma entre **1 y 5 minutos** mientras el comercio valida el ticket y se sincroniza en la red.\n\n` +
        `Actualmente tu saldo registrado es de **${balance} bunz**.\n\n` +
        `💡 **Tip rápido**: Si acabas de consumir en un comercio, asegúrate de que el cajero haya escaneado tu QR de Rabbitty o ingresado tu identificador. Si pasaron más de 10 minutos, avísanos con la palabra **"soporte"** o toca el botón abajo para revisarlo de inmediato.`,
      type: 'TEXT',
      metadata: null,
      suggestions: ['Ver mi saldo', 'Soporte', 'Explorar comercios'],
      options: [],
      orderDraft: null,
    };
  }

  // 1. Pregunta sobre ganar bunz / qué son los bunz
  if (/como gano bunz|que son los bunz|como ganar bunz|que es un bunz|para que sirven los bunz|explicame los bunz/.test(nc)) {
    const balanceInfo = ctx.user ? ` Actualmente tienes **${ctx.user.balance} bunz** disponibles.` : '';
    return {
      content:
        `¡Qué onda! 🐰 Ganar bunz en Rabbitty es súper fácil:${balanceInfo}\n\n` +
        `1️⃣ **Consume en Comercios Aliados**: Visita cualquiera de nuestros aliados y escanea tu ticket en caja con el botón **Escanear** para recibir desde el **10% hasta el 30%** de tu consumo de vuelta en bunz.\n` +
        `2️⃣ **Invita Amigos (Share & Win)**: Comparte tu link en la sección Referidos y llévate bunz extra cada vez que tus amigos completen consumos.\n` +
        `3️⃣ **Completa Misiones y Logros**: Revisa tu perfil en Insignias y Misiones para desbloquear recompensas adicionales.\n\n` +
        `¿Te gustaría ver comercios aliados donde puedes ganar bunz ahorita?`,
      type: 'TEXT',
      metadata: null,
      suggestions: ['Recomiéndame un lugar', 'Cafés cerca ☕', 'Ver mapa Freehands'],
      options: [],
      orderDraft: null,
    };
  }

  // 2. Click en sugerencia "Usar mi ubicación"
  if (/usar mi ubicacion|mi ubicacion|compartir ubicacion/.test(nc)) {
    if (typeof lat === 'number' && typeof lng === 'number') {
      // Ya tiene ubicación, buscar los más cercanos
      const near = rankBusinesses(ctx.allBusinesses, 'cerca', lat, lng).slice(0, 3);
      if (near.length > 0) {
        const lines = near
          .map((b, i) => {
            const dist = haversineKm(lat, lng, b.lat, b.lng);
            const d = ` · ${dist < 1 ? Math.round(dist * 1000) + ' m' : dist.toFixed(1) + ' km'}`;
            return `${i + 1}. **${b.name}** (${b.category})${d} · +${b.rewardPercentage}% bunz`;
          })
          .join('\n');
        return {
          content: `¡Listo! 📍 Detecté tu ubicación. Aquí tienes los lugares más cercanos a ti:\n\n${lines}\n\n¿A cuál te gustaría ir? Puedo darte el contacto o mostrarte cómo llegar.`,
          type: 'OPTIONS',
          metadata: null,
          suggestions: ['Cómo llego 🗺️', 'Ver otros lugares', '¿Cómo gano bunz?'],
          options: mapToOptions(near, lat, lng),
          orderDraft: null,
        };
      }
    }
    return {
      content: '¡De acuerdo! 📍 Toca el botón del pin **📍** en la barra inferior para compartir tu ubicación exacta y te muestro los lugares más cercanos al instante.',
      type: 'TEXT',
      metadata: null,
      suggestions: ['Ver todos los comercios', 'Cafés cerca ☕', '¿Cómo gano bunz?'],
      options: [],
      orderDraft: null,
    };
  }

  // 3. Click en "Ver todos" o "Buscar por dirección"
  if (/ver todos|todos los comercios|buscar por direccion/.test(nc)) {
    const top = ctx.allBusinesses.slice(0, 4);
    const lines = top.map((b, i) => `${i + 1}. **${b.name}** (${b.category}) · +${b.rewardPercentage}% bunz`).join('\n');
    return {
      content: `¡Aquí tienes algunos de nuestros mejores comercios aliados! 🐰\n\n${lines}\n\n¿Quieres que te muestre los detalles de alguno o prefieres una categoría específica?`,
      type: 'OPTIONS',
      metadata: null,
      suggestions: ['Cafés ☕', 'Restaurantes 🍽️', 'Bares 🍻'],
      options: mapToOptions(top, lat, lng),
      orderDraft: null,
    };
  }

  // 4. Preguntas geolocalizadas sin coordenadas (solo preguntar si no hay coordenadas)
  const wantsGeolocated = /cerca|ahorita|aqui|mi zona|caminando/.test(nc);
  if (wantsGeolocated && !(typeof lat === 'number' && typeof lng === 'number')) {
    // Si no tiene ubicación pero hay comercios en el directorio, mostrar los mejores y sugerir compartir ubicación
    const featured = ctx.businesses.slice(0, 3);
    if (featured.length > 0) {
      const lines = featured
        .map((b, i) => `${i + 1}. **${b.name}** (${b.category}) · +${b.rewardPercentage}% bunz`)
        .join('\n');
      return {
        content:
          `Para darte las distancias exactas a tu posición, toca el pin **📍** abajo para compartir tu ubicación.\n\n` +
          `Mientras tanto, aquí te dejo opciones top en la ciudad:\n\n${lines}\n\n¿Te interesa alguna o buscas algo en particular?`,
        type: 'OPTIONS',
        metadata: null,
        suggestions: ['Usar mi ubicación', 'Cafés ☕', '¿Cómo gano bunz?'],
        options: mapToOptions(featured, lat, lng),
        orderDraft: null,
      };
    }
  }

  // 5. Búsqueda de coincidencias en negocios
  const matches = rankBusinesses(ctx.allBusinesses, content, lat, lng).slice(0, 3);
  if (matches.length >= 2) {
    const lines = matches
      .map((b, i) => {
        let d = '';
        if (typeof lat === 'number' && typeof lng === 'number') {
          const dist = haversineKm(lat, lng, b.lat, b.lng);
          d = ` · ${dist < 1 ? Math.round(dist * 1000) + ' m' : dist.toFixed(1) + ' km'}`;
        }
        const open = isBusinessOpen(b) ? 'Abierto ahora' : 'Cerrado';
        return `${i + 1}. **${b.name}** (${b.category})${d} · ${open} · +${b.rewardPercentage}% bunz`;
      })
      .join('\n');
    return {
      content: `¡Qué onda! Te encontré estas opciones:\n\n${lines}\n\n¿Cuál te late? Puedo ayudarte a llegar o darte su contacto.`,
      type: 'OPTIONS',
      metadata: null,
      suggestions: suggestionsFor(content, true, true),
      options: mapToOptions(matches, lat, lng),
      orderDraft: null,
    };
  }

  if (matches[0]) {
    const matched = matches[0];
    const balanceLine = ctx.user && ctx.user.balance > 0 ? `\n💰 Tienes **${ctx.user.balance} bunz** disponibles para canjear.` : '';
    let dline = '';
    if (typeof lat === 'number' && typeof lng === 'number') {
      const dist = haversineKm(lat, lng, matched.lat, matched.lng);
      dline = ` | ${dist < 1 ? Math.round(dist * 1000) + ' m' : dist.toFixed(1) + ' km'}`;
    }
    return {
      content:
        `¡Qué onda! 🐰 Te recomiendo **${matched.name}** (${matched.category})${dline}.\n\n` +
        `📍 Dirección: ${matched.address}\n` +
        `🎁 Recompensa: **+${matched.rewardPercentage}% en bunz** con cada consumo.` +
        balanceLine +
        `\n\n¿Quieres ver su perfil completo o saber cómo llegar?👇\n` +
        `[COMERCIO_ACTION id="${matched.id}" name="${matched.name}"]`,
      type: 'TEXT',
      metadata: null,
      suggestions: suggestionsFor(content, true),
      options: mapToOptions([matched], lat, lng),
      orderDraft: null,
    };
  }

  const topFeatured = ctx.allBusinesses.slice(0, 3);
  const featuredLines = topFeatured.length > 0
    ? '\n\nAquí tienes algunos de los favoritos de la comunidad:\n' +
      topFeatured.map((b, i) => `${i + 1}. **${b.name}** (${b.category}) · +${b.rewardPercentage}% bunz`).join('\n')
    : '';

  return {
    content:
      '¡Qué onda! 🐰 Soy Bunzy, tu asistente de Rabbitty. ' +
      'Dime qué se te antoja hoy (café, pizza, mariscos, tacos, cocteles...) o qué necesitas (ver mi saldo, transferir bunz, cómo llegar a un lugar).' +
      featuredLines,
    type: topFeatured.length > 0 ? 'OPTIONS' : 'TEXT',
    metadata: null,
    suggestions: ['Cafés cerca ☕', 'Restaurantes 🍽️', '¿Cómo gano bunz?', 'Mi QR de pago'],
    options: mapToOptions(topFeatured, lat, lng),
    orderDraft: null,
  };
}

async function runOpenAI(
  content: string,
  ctx: BunzyContext,
  history: ChatMessage[],
  lat?: number | null,
  lng?: number | null,
  channel: 'app' | 'whatsapp' = 'app',
): Promise<string | null> {
  const OpenAI = (await import('openai')).default;
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    timeout: Number(process.env.OPENAI_TIMEOUT_MS) || 15000,
    maxRetries: 1,
  });

  const tools = [
    {
      type: 'function' as const,
      function: {
        name: 'buscar_negocios',
        description: 'Busca negocios afiliados de Rabbitty por categoría, nombre o tipo de comida.',
        parameters: {
          type: 'object',
          properties: { consulta: { type: 'string', description: 'Qué busca el usuario' } },
          required: ['consulta'],
        },
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'buscar_negocios_cercanos',
        description: 'Busca negocios cercanos con filtro por categoría. Prioriza abiertos ahora si soloAbiertosAhora=true.',
        parameters: {
          type: 'object',
          properties: {
            consulta: { type: 'string' },
            categoria: { type: 'string' },
            soloAbiertosAhora: { type: 'boolean', default: true },
            max: { type: 'number', default: 3 },
          },
          required: ['consulta'],
        },
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'obtener_contacto_comercio',
        description: 'Devuelve contacto (teléfono/WhatsApp, dirección) de un comercio.',
        parameters: {
          type: 'object',
          properties: { businessId: { type: 'string' } },
          required: ['businessId'],
        },
      },
    },
    {
      type: 'function' as const,
      function: {
        name: 'consultar_mis_bunz',
        description: 'Devuelve el saldo de bunz, hops y nivel del usuario.',
        parameters: { type: 'object', properties: {} },
      },
    },
  ];

  const conversationMessages: import('openai/resources/chat/completions').ChatCompletionMessageParam[] = [
    { role: 'system', content: buildSystemPrompt(ctx, lat, lng, channel) },
    ...history,
  ];

  for (let round = 0; round < 2; round += 1) {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: conversationMessages,
      tools,
      tool_choice: 'auto',
      max_tokens: 350,
      temperature: 0.7,
    });

    const choice = completion.choices[0]?.message;
    if (!choice) return null;

    if (choice.tool_calls && choice.tool_calls.length > 0) {
      conversationMessages.push(choice);
      for (const call of choice.tool_calls) {
        let result = 'Sin resultados';
        if (call.type === 'function' && call.function.name === 'buscar_negocios') {
          try {
            const args = JSON.parse(call.function.arguments || '{}') as { consulta?: string };
            const found = rankBusinesses(ctx.allBusinesses, args.consulta || content, lat, lng).slice(0, 5);
            result = buildDirectory(found, lat, lng) || 'Sin resultados';
          } catch {
            result = 'Sin resultados';
          }
        } else if (call.type === 'function' && call.function.name === 'buscar_negocios_cercanos') {
          try {
            const args = JSON.parse(call.function.arguments || '{}') as {
              consulta?: string;
              soloAbiertosAhora?: boolean;
              max?: number;
            };
            let found = rankBusinesses(ctx.allBusinesses, args.consulta || content, lat, lng);
            if (args.soloAbiertosAhora) found = found.filter((b) => isBusinessOpen(b));
            const max = args.max ?? 3;
            found = found.slice(0, max);
            result = buildDirectory(found, lat, lng) || 'Sin resultados abiertos ahora';
          } catch {
            result = 'Sin resultados';
          }
        } else if (call.type === 'function' && call.function.name === 'obtener_contacto_comercio') {
          try {
            const args = JSON.parse(call.function.arguments || '{}') as { businessId?: string };
            const b = ctx.allBusinesses.find((x) => x.id === args.businessId);
            if (!b) result = 'No encontrado';
            else {
              const extra = b as BusinessRow & { phone?: string | null; whatsapp?: string | null };
              const tel = extra.phone ?? extra.whatsapp ?? 'No registrado';
              const wa = extra.whatsapp ?? 'No registrado';
              result = `Comercio: ${b.name}\nDirección: ${b.address}\nTeléfono: ${tel}\nWhatsApp: ${wa}`;
            }
          } catch {
            result = 'Sin resultados';
          }
        } else if (call.type === 'function' && call.function.name === 'consultar_mis_bunz') {
          result = ctx.user
            ? `Saldo: ${ctx.user.balance} bunz, hops: ${ctx.user.hops}, nivel: ${ctx.user.levelName || 'Base'}`
            : 'Datos no disponibles';
        }
        conversationMessages.push({ role: 'tool', tool_call_id: call.id, content: result });
      }
      continue;
    }

    return choice.content?.trim() || null;
  }

  const last = conversationMessages[conversationMessages.length - 1];
  return last && last.role === 'assistant' && typeof last.content === 'string' ? last.content : null;
}

async function runOllama(
  ctx: BunzyContext,
  history: ChatMessage[],
  lat?: number | null,
  lng?: number | null,
  channel: 'app' | 'whatsapp' = 'app',
): Promise<string | null> {
  const OLLAMA_URL = process.env.OLLAMA_API_URL;
  if (!OLLAMA_URL) return null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Number(process.env.OLLAMA_TIMEOUT_MS) || 25000);
    const ollamaKey = process.env.OLLAMA_API_KEY;
    const res = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(ollamaKey ? { Authorization: `Bearer ${ollamaKey}` } : {}),
      },
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL || 'qwen2.5:7b',
        messages: [{ role: 'system', content: buildSystemPrompt(ctx, lat, lng, channel) }, ...history],
        stream: false,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as { message?: { content?: string } };
    return data.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

export interface BunzyAssistInput {
  mode: 'draft' | 'summarize' | 'admin_qa' | 'marketing_proposal';
  intent?: string;
  otherName?: string;
  messages: { fromMe: boolean; content: string }[];
}

/**
 * Bunzy como asistente dentro de un chat interno (Rabbitter ↔ Rabbitter / Negocio)
 * y Co-Pilot comercial para Afiliados.
 * Modos:
 * - 'draft': Redacta un mensaje sugerido al cliente.
 * - 'summarize': Resume la conversación.
 * - 'admin_qa': Responde dudas de Admin/POS.
 * - 'marketing_proposal': Redacta una propuesta de campaña comercial con incentivo, tope y vigencia para aprobación del afiliado.
 */
export async function generateBunzyAssist(input: BunzyAssistInput): Promise<string> {
  const transcript = input.messages
    .slice(-12)
    .map((m) => `${m.fromMe ? 'Yo' : input.otherName || 'Contacto'}: ${m.content}`)
    .join('\n');

  // RAG Fase 0: grounding también en el Co-Pilot admin_qa (fragmentos oficiales)
  let kbContext = '';
  if (input.mode === 'admin_qa' && process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'dummy_key_for_build') {
    try {
      const hits = await searchKnowledge(input.intent || '', { limit: 3 });
      if (hits.length > 0) {
        kbContext = `\n\nCONOCIMIENTO OFICIAL RECUPERADO (responde con base aquí, cita ej. "(Fuente: FAQ faq:06)"; si no está, NO inventes):\n${hits
          .map((h) => `· [Fuente: ${h.sourceType} ${h.sourceId}] ${h.content}`)
          .join('\n')}`;
      }
    } catch { /* sin RAG → prompt normal */ }
  }

  const system =
    input.mode === 'admin_qa'
      ? `Eres Bunzy 🐰, el concierge y asistente experto de Rabbitty en POS, Administración, KDS de cocina, Kiosko y Finanzas.
Responde de forma concisa, clara y amigable a la consulta del usuario. Reglas clave que dominas:
- Apertura de caja: botón 'Caja cerrada · Abrir' con PIN de 4 dígitos y fondo inicial de cambio.
- Retiros y gastos menores (agua, insumos, café): se registran en 'Caja / Turno' -> 'Retiro' con su nota; se descuentan automáticamente del efectivo en gaveta y el sistema avisa si no hay fondos suficientes.
- Cierre Z: primero cotejar vouchers de terminal bancaria física con la pantalla (tarjetas no van en efectivo); luego contar efectivo de gaveta y firmar con PIN de cajero y PIN de manager.
- Configuración del negocio: TODA vive en 'Mi negocio' (/perfil-negocio) con 5 pestañas — Perfil público (nombre, Acerca de, dirección, sitio web, portada y logo, horario, % cashback, canal del chat), Sucursal (ticket, slug/QR, contacto, datos fiscales), Operación POS (Happy Hour, USD, horas de expiración de comandas, sonido de pedidos, propinas, gratificación 5/10/15%), Bunz (acepta, mín/máx, % máximo de la cuenta, límite diario) y Equipo (accesos a Menú /menu, Personal /staff, Impresoras /hardware, Sucursales /restaurants). Si preguntan "dónde configuro X", manda ahí y NO a Ajustes.
- Seguridad de la cuenta (2FA, Face ID/huella, dispositivos confiables): Ajustes → Seguridad. Cada cuenta tiene sus propias llaves (también los negocios).
- Manual visual imprimible: disponible en '/operations-manual'.
- Membresías: el afiliado crea planes (precio, cuota mensual/trimestral/semestral/anual y beneficios con ciclo diario/semanal/mensual o toda la vigencia) en Admin → Membresías, los publica, y los vende en caja (pestaña Miembros → Vender plan en caja, buscando al cliente por @handle/teléfono/código). El canje en caja: el cliente muestra su QR dorado (rota cada 30s) y el POS lo escanea en el modal de escaneo de Rabbitter; también hay canje manual en Admin → Membresías → Canje en caja. El pago self-service del cliente es con Stripe Connect (perfil del negocio → Membresías → Suscribirse).
Tono mexicano profesional, empático y fresco. Máximo 80 palabras.${kbContext}`
      : input.mode === 'marketing_proposal'
        ? `Eres Bunzy 🐰 Co-Pilot de Marketing para Afiliados de Rabbitty.
El afiliado quiere una propuesta de campaña comercial.
IMPORTANTE:
1. Jamás inventes saldos ni emitas Bunz directamente. Toda bonificación propuesta debe tener un límite claro (tope de Bunz o % moderado de cashback) y vigencia temporal (ej. 2 horas o 48 horas).
2. Redacta una propuesta lista para que el afiliado la revise y apruebe con 3 secciones breves:
- [Mensaje para el cliente]: Texto cordial, tentador y fresco.
- [Condición de recompensa]: % de cashback aplicable al pagar en caja (máximo tope razonable).
- [Vigencia recomendada]: Duración de la promoción.
Tono mexicano entusiasta, profesional y claro. Máximo 75 palabras.`
      : input.mode === 'summarize'
        ? `Eres Bunzy 🐰, asistente oficial de Rabbitty. Resume en 2 o 3 viñetas muy breves de qué se habló en esta conversación y, si aplica, cuál es el siguiente paso pendiente. Tono mexicano fresco y directo. Responde en español, máximo 60 palabras.`
        : `Eres Bunzy 🐰, asistente oficial de Rabbitty. Redacta UN mensaje breve, natural y cordial para que el usuario lo envíe en este chat${input.otherName ? ` con ${input.otherName}` : ''}. ${
            input.intent ? `Lo que el usuario quiere decir: "${input.intent}".` : 'Ayúdalo a responder al último mensaje de forma clara y amable.'
          } Devuelve SOLO el texto del mensaje, sin comillas, sin prefijos ni explicaciones, máximo 40 palabras.`;

  if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'dummy_key_for_build') {
    try {
      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: input.intent || transcript || '(Aún no hay mensajes previos)' },
        ],
        max_tokens: 180,
        temperature: 0.7,
      });
      const text = completion.choices[0]?.message?.content?.trim();
      if (text) return text;
    } catch (err) {
      console.error('[BunzyAssist OpenAI Error]:', err);
    }
  }

  // Fallback heurístico (sin proveedor de IA)
  if (input.mode === 'admin_qa') {
    const matchedFaq = matchFaq(input.intent || '');
    if (matchedFaq) return `🐰 ${matchedFaq.a}`;
    return '🐰 En Rabbitty POS puedes cobrar, gestionar mesas, operar la caja por turnos con PIN (apertura, retiros, arqueo ciego y cierre Z), y enviar órdenes a cocina en KDS.';
  }
  if (input.mode === 'marketing_proposal') {
    return `🐰 Propuesta lista para revisión:
• Mensaje: "¡Hola! Te extrañamos por aquí. Ven hoy y recibe un bono especial en tu consumo al pagar en caja."
• Incentivo sugerido: +10% de cashback en Bunz (tope máx 30 Bunz).
• Vigencia sugerida: 48 horas.
¿Deseas activarla?`;
  }
  if (input.mode === 'summarize') {
    const last = input.messages
      .slice(-3)
      .map((m) => `${m.fromMe ? 'Yo' : input.otherName || 'Contacto'}: ${m.content}`)
      .join(' · ');
    return last ? `Esto es lo más reciente: ${last}` : 'Aún no hay mensajes para resumir.';
  }
  return (input.intent || '').trim() || '¡Hola! ¿Cómo estás? Quedo al pendiente, cualquier cosa me dices. 🙌';
}

export async function generateBunzyReply(input: BunzyInput): Promise<BunzyReply> {
  const ctx = await loadContext(input);
  const history = await loadHistory(input.conversationId);

  // ── Bunzy Supreme Fase 0 (RAG): grounding institucional con citas ──
  // Se inyecta como contexto del system prompt (OpenAI Y Ollama). Sin key o
  // tabla vacía devuelve [] y el chat vive igual (gradación sin ruptura).
  // Falla del RAG jamás rompe el chat: searchKnowledge atrapa sus errores.
  if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'dummy_key_for_build') {
    try {
      ctx.kb = await searchKnowledge(input.content, { limit: 3 });
    } catch (err) {
      console.warn('[BunzyRAG] retrieval falló (se continúa sin RAG):', err instanceof Error ? err.message : err);
    }
  }

  // Fallback -2: pide QR de pago / recibir bunz
  const nc0 = normalizeText(input.content);
  if (
    /\b(mi qr|qr de pago|codigo de pago|codigo qr|recibir bunz|recibir pago|pagame|pagame con qr|mostrar qr|escanear qr)\b/.test(nc0) ||
    (/qr/.test(nc0) && /pag|bunz|cobrar|rece/.test(nc0))
  ) {
    const handle = ctx.user?.username ? `@${ctx.user.username}` : ctx.user?.id || '';
    return {
      content:
        `🐰 ¡Claro! Aquí tienes tu QR de pago. Muestra este código para que te transfieran bunz.\n\n` +
        (handle ? `Tu identificador es **${handle}**.` : 'Inicia sesión para generar tu código.'),
      type: 'TEXT',
      metadata: null,
      suggestions: ['Enviar bunz', 'Ver mi saldo'],
      options: [],
      orderDraft: null,
      transferRequest: null,
      receiveQr: handle ? { handle } : null,
    };
  }

  // Fallback -1: intención de transferencia conversacional → tarjeta de confirmación
  const transfer = parseTransferIntent(input.content, ctx.user?.firstName || undefined);
  if (transfer) {
    const who = transfer.recipient || '¿a quién?';
    return {
      content:
        `🐰 ¿Quieres enviar **${transfer.amount} bunz** a **${who}**?` +
        (transfer.note ? `\n📝 Nota: "${transfer.note}"` : '') +
        `\n\nRevisa los datos y confirma abajo.`,
      type: 'TEXT',
      metadata: null,
      suggestions: ['Ver mi saldo', 'Cancelar'],
      options: [],
      orderDraft: null,
      transferRequest: transfer,
    };
  }

  // Fallback -0.5: Reporte de Bug o Feedback directo a Bunzy en la app móvil
  const isMobileBug = /\b(bug|error|fallo|falla|se trabó|no sirve|se congeló|no carga|problema técnico|problema tecnico|crash)\b/i.test(nc0);
  const isMobileFeedback = /\b(feedback|sugerencia|mejora|recomiendo|estaría genial|estaría bien|idea para la app)\b/i.test(nc0);

  if (isMobileBug || isMobileFeedback) {
    const adminTelegramIds = (process.env.ADMIN_TELEGRAM_IDS || '798431743').split(',').map((s) => s.trim()).filter(Boolean);
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const tag = isMobileBug ? '🐞 REPORTE DE ERROR VÍA BUNZY (MOBILE APP)' : '💡 FEEDBACK VÍA BUNZY (MOBILE APP)';
    const sender = ctx.user ? `Usuario ID: ${ctx.user.id} (@${ctx.user.username || 'Sin alias'})` : 'Usuario Móvil / App';

    const dispatchText =
      `${tag}\n\n` +
      `📝 Mensaje:\n${input.content.trim()}\n\n` +
      `👤 Remitente: ${sender}\n` +
      `📱 Plataforma: App Móvil / Telegram MiniApp\n` +
      `🤖 Asistente: Bunzy Concierge`;

    if (token) {
      for (const adminId of adminTelegramIds) {
        fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: adminId, text: dispatchText, disable_web_page_preview: true }),
        }).catch(() => {});
      }
    }

    return {
      content: isMobileBug
        ? '🐰 ¡Gracias por avisarme! Acabo de registrar tu reporte de error y enviarlo al equipo de desarrollo de Rabbitty para resolverlo a la brevedad. 🛠️'
        : '🐰 ¡Me encanta tu idea! Ya compartí tu sugerencia con el equipo de Rabbitty para tenerla en cuenta en las próximas actualizaciones. ¡Gracias por ayudarnos a mejorar! ✨',
      type: 'TEXT',
      metadata: null,
      suggestions: ['Ver mi saldo', 'Explorar comercios', 'Soporte'],
      options: [],
      orderDraft: null,
      transferRequest: null,
    };
  }

  // Fallback 0: pregunta de soporte → responde con FAQ conciso + enlace
  const faqMatch = matchFaq(input.content);
  if (faqMatch) {
    return {
      content: `🐰 ${faqMatch.q}\n\n${faqMatch.a}\n\n¿Necesitas algo más? Escribe "soporte" o ve a Soporte > FAQs/Docs.`,
      type: 'TEXT',
      metadata: null,
      suggestions: ['Ver todas las FAQs', 'Ver documentación'],
      options: [],
      orderDraft: null,
    };
  }

  let text: string | null = null;
  if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'dummy_key_for_build') {
    try {
      text = await runOpenAI(input.content, ctx, history, input.lat, input.lng, input.channel || 'app');
    } catch (err) {
      console.error('[Bunzy OpenAI Error]:', err);
    }
  }
  if (!text) text = await runOllama(ctx, history, input.lat, input.lng, input.channel || 'app');
  const fallback = heuristicReply(input.content, ctx, input.lat, input.lng);
  if (!text) return fallback;

  const metadata = businessCardFromText(text, ctx.allBusinesses);
  // H21: gate de rol — un Rabbitter nunca recibe sugerencias de admin/negocio
  const isAdmin = ctx.isAdminSide === true || (ctx.userRole ?? 'USER') !== 'USER';
  const suggestions = suggestionsFor(input.content, Boolean(metadata))
    .filter((sx) => isAdmin || !/POS|Admin|admin|caja|Caja|KDS|cocina/i.test(sx));
  return {
    content: text,
    type: metadata ? 'CARD' : fallback.type,
    metadata,
    suggestions,
    options: fallback.options,
    orderDraft: fallback.orderDraft,
  };
}

export interface BunzyGuestInput {
  content: string;
  channel?: 'whatsapp' | 'landing';
  /** Si existe, se usa el historial de la conversación (lead de WhatsApp). */
  conversationId?: string | null;
}

/**
 * Bunzy para quien aún no tiene cuenta Rabbitty (lead de WhatsApp / soporte
 * público de la landing). Usa la misma identidad canónica, FAQs y RAG, pero
 * sin datos de cuenta ni acciones in-app; su objetivo es orientar y convertir
 * con enlaces oficiales.
 */
export async function generateBunzyGuestReply(
  input: BunzyGuestInput,
): Promise<{ content: string; suggestions: string[] }> {
  const channelKey: BunzyChannel = input.channel === 'landing' ? 'landing_support' : 'whatsapp_lead';
  const content = input.content.trim();
  if (!content) {
    return { content: '🐰 ¿En qué te ayudo con Rabbitty?', suggestions: ['¿Qué son los Bunz?', 'Quiero afiliar mi negocio', 'Descargar app'] };
  }

  const history: ChatMessage[] = input.conversationId
    ? await loadHistory(input.conversationId)
    : [];
  const messages: ChatMessage[] =
    history.length > 0 && history[history.length - 1].role === 'user'
      ? history
      : [...history, { role: 'user', content }];

  let kbContext = '';
  try {
    const hits = await searchKnowledge(content, { limit: 3 });
    if (hits.length > 0) {
      kbContext = `\n\nCONOCIMIENTO OFICIAL RECUPERADO (RAG — úsalo antes que tu memoria, cita la fuente):\n${hits
        .map((h) => `· [Fuente: ${h.sourceType} ${h.sourceId} · relevancia ${(h.score * 100).toFixed(0)}%] ${h.content}`)
        .join('\n')}`;
    }
  } catch {
    /* sin RAG */
  }

  const faq = matchFaq(content);
  let publicDirectory = '';
  try {
    const businesses = await db.query.ownedBusinesses.findMany({
      where: inArray(ownedBusinesses.status, ['VERIFIED', 'APPROVED']),
      limit: 8,
      columns: { name: true, category: true, address: true, rewardPercentage: true },
    });
    if (businesses.length > 0) {
      publicDirectory = businesses
        .map(
          (b) =>
            `- ${b.name} (${b.category || 'Negocio'}) · +${b.rewardPercentage || 0}% bunz${b.address ? ` · ${b.address}` : ''}`,
        )
        .join('\n');
    }
  } catch {
    /* sin directorio público */
  }
  const system = `${buildBunzyChannelPrompt(channelKey)}

CONOCIMIENTO OFICIAL DE RABBITTY:
${SUPPORT_KNOWLEDGE}${faq ? `\n\nFAQ RELACIONADA:\nP: ${faq.q}\nR: ${faq.a}` : ''}${kbContext}

NEGOCIOS AFILIADOS REALES (público, sin datos de cuenta; puedes mencionarlos si preguntan dónde usar o canjear Bunz, sin inventar horarios ni promociones):
${publicDirectory || '(sin negocios públicos cargados en este momento)'}

REGLAS DE RESPUESTA:
- Responde en español, máximo ~120 palabras, texto plano (en WhatsApp usa *negrita* simple; nada de tablas).
- No inventes precios, montos, fechas, saldos ni negocios. Si no sabes, comparte ${BUNZY_PUBLIC_LINKS.support}.
- Cierra con un solo CTA claro y correcto según la intención: descargar app (${BUNZY_PUBLIC_LINKS.download}), afiliar negocio (${BUNZY_PUBLIC_LINKS.businessOnboarding}) o soporte (${BUNZY_PUBLIC_LINKS.support}).
- Si la persona dice que ya tiene cuenta o pregunta por su saldo/datos, pídele iniciar sesión en ${BUNZY_PUBLIC_LINKS.app} con su mismo número; nunca inventes datos de cuenta.`;

  const openAiKey = process.env.OPENAI_API_KEY;
  if (openAiKey && openAiKey !== 'dummy_key_for_build') {
    try {
      const OpenAI = (await import('openai')).default;
      const openai = new OpenAI({
        apiKey: openAiKey,
        timeout: Number(process.env.OPENAI_TIMEOUT_MS) || 15000,
        maxRetries: 1,
      });
      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: system },
          ...messages.map((m) => ({ role: m.role, content: m.content })),
        ],
        max_tokens: 320,
        temperature: 0.6,
      });
      const text = completion.choices[0]?.message?.content?.trim();
      if (text) {
        return { content: text, suggestions: ['Descargar app', 'Afiliar mi negocio', 'Hablar con soporte'] };
      }
    } catch (err) {
      console.error('[BunzyGuest OpenAI Error]:', err);
    }
  }

  const ollamaUrl = process.env.OLLAMA_API_URL;
  if (ollamaUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), Number(process.env.OLLAMA_TIMEOUT_MS) || 20000);
      const res = await fetch(ollamaUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.OLLAMA_API_KEY ? { Authorization: `Bearer ${process.env.OLLAMA_API_KEY}` } : {}),
        },
        body: JSON.stringify({
          model: process.env.OLLAMA_MODEL || 'qwen2.5:7b',
          messages: [{ role: 'system', content: system }, ...messages],
          stream: false,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as { message?: { content?: string } };
        const text = data.message?.content?.trim();
        if (text) {
          return { content: text, suggestions: ['Descargar app', 'Afiliar mi negocio', 'Hablar con soporte'] };
        }
      }
    } catch {
      /* fallback estático */
    }
  }

  if (faq) {
    return {
      content: `🐰 ${faq.q}\n\n${faq.a}\n\nDescarga Rabbitty en ${BUNZY_PUBLIC_LINKS.download} o afilia tu negocio en ${BUNZY_PUBLIC_LINKS.businessOnboarding}.`,
      suggestions: ['Descargar app', 'Afiliar mi negocio', 'Hablar con soporte'],
    };
  }

  return {
    content:
      `🐰 ¡Hola! Soy Bunzy, el asistente oficial de Rabbitty.\n\n` +
      `En Rabbitty ganas *Bunz* (puntos de lealtad, no dinero) cuando consumes en negocios afiliados y los canjeas en la red.\n` +
      `📲 Descarga la app e inicia sesión con tu número: ${BUNZY_PUBLIC_LINKS.download}\n` +
      `🏪 ¿Tienes un negocio? Afílialo aquí: ${BUNZY_PUBLIC_LINKS.businessOnboarding}\n` +
      `💬 ¿Dudas? ${BUNZY_PUBLIC_LINKS.support}`,
    suggestions: ['¿Qué son los Bunz?', 'Quiero afiliar mi negocio', 'Descargar app'],
  };
}

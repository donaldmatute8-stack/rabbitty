/**
 * ── Política de suspensión de Neon según hora y giro ────────────────────────
 *
 * El problema: `suspend_timeout_seconds` es UN valor para todo el endpoint, pero
 * no todas las horas valen lo mismo. Cada despertar cuesta `suspend_timeout`
 * segundos de cómputo; con 300 s, un solo pedido a las 3 am mantiene la base
 * despierta 5 minutos. Con 60 s (el mínimo de Neon), 1 minuto.
 *
 * La solución: no adivinar por reloj global ni por lista de ciudades, sino
 * derivar la ventana de cada negocio de SUS datos:
 *
 *  - Histograma de pedidos reales de los últimos 45 días en la zona horaria del
 *    negocio (`restaurants.timezone`). Eso ya contempla región y horario de
 *    verano, sin tabla de configuración que se desactualice.
 *  - Si el negocio tiene pocos pedidos para inferir (< 30), se usa la ventana
 *    comercial por defecto (08:00–23:00 locales): mejor pagar 5 min de más que
 *    arriesgar un arranque en frío en plena venta.
 *  - Los giros nocturnos (`businessType` bar/club/antro/…) siempre suman
 *    18:00–05:00, aunque todavía no tengan pedidos a esa hora. Un club que abre
 *    a medianoche no aparece en el histograma de la primera semana.
 *
 * Resultado:
 *  - Dentro de la ventana de cualquier negocio → 300 s (respuesta caliente).
 *  - Fuera de toda ventana → 60 s, **si el plan lo permite**.
 *
 * Piso del plan (medido el 15 dic 2026): en **Launch el mínimo es 300 s**. Neon
 * responde 412 "suspend interval is too short for your plan" a 60/120/180/240.
 * Por eso el piso se *aprende* del rechazo y se recuerda: hoy la base se queda
 * en 300 s siempre, y el día que el proyecto suba de plan el valor barato entra
 * solo. Mientras tanto, la ventana de los negocios no se desperdicia: manda la
 * cadencia del planificador (15 min despierto, 60 min dormido), que es el otro
 * costo real.
 *
 * Reglas de seguridad:
 *  - Solo se toca `suspend_timeout_seconds`; nunca CU ni storage.
 *  - Si la API falla, no se reintenta en bucle: se deja como está y se registra.
 *  - El plan se cachea 6 h: los horarios cambian lento y no queremos una
 *    consulta por ciclo.
 *  - `ensureNeonConfig` ya no impone 300 s: esa decisión es de este módulo.
 */

import { getNeonEndpoint, neonConfigured, setNeonSuspendSeconds } from "./ops-neon";

export const HOT_SECONDS = 300;
export const COLD_SECONDS = 60;

const PLAN_TTL_MS = 6 * 60 * 60_000;
const PAD_HOURS = 1;
const MIN_ORDERS_FOR_PLAN = 30;
const DEFAULT_FROM = 8;
const DEFAULT_TO = 23; // exclusivo: 8..22
const NIGHTLIFE_FROM = 18;
const NIGHTLIFE_TO = 5; // cruza medianoche

/** Giros que operan de noche. Se comparan en minúsculas sin acentos. */
const NIGHTLIFE_TYPES = new Set([
  "bar",
  "club",
  "nightclub",
  "antro",
  "cantina",
  "lounge",
  "discoteca",
  "cerveceria",
  "pulqueria",
  "mezcaleria",
]);

export type TenantPlan = {
  slug: string;
  timezone: string;
  businessType: string;
  /** 24 posiciones: true = se espera operación en esa hora local. */
  hours: boolean[];
  /** De dónde salió la ventana, para poder explicarla en el log. */
  source: "orders" | "default" | "nightlife";
  orders: number;
};

// ─── Funciones puras (probadas sin base) ──────────────────────────────────────

/** Hora local 0–23 de un instante en una zona IANA. */
export function localHour(now: Date, timezone: string): number {
  try {
    return Number(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        hour: "2-digit",
        hourCycle: "h23",
      }).format(now),
    );
  } catch {
    return now.getUTCHours();
  }
}

function defaultHours(): boolean[] {
  return Array.from({ length: 24 }, (_, h) => h >= DEFAULT_FROM && h < DEFAULT_TO);
}

function nightlifeHours(): boolean[] {
  return Array.from(
    { length: 24 },
    (_, h) => h >= NIGHTLIFE_FROM || h < NIGHTLIFE_TO,
  );
}

/** Un hueco de una sola hora entre dos horas activas casi siempre es un receso. */
function fillSingleHoles(hours: boolean[]): boolean[] {
  return hours.map((on, h) =>
    on || (hours[(h + 23) % 24] && hours[(h + 1) % 24]),
  );
}

/** Colchón de una hora a cada lado: el último pedido no siempre cae en la hora. */
function padOneHour(hours: boolean[]): boolean[] {
  return hours.map((on, h) => on || hours[(h + 23) % 24] || hours[(h + 1) % 24]);
}

export function isNightlife(businessType: string): boolean {
  return NIGHTLIFE_TYPES.has(
    businessType
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim(),
  );
}

/** Ventana de un negocio a partir de su histograma de pedidos por hora local. */
export function planHours(counts: number[], businessType: string): boolean[] {
  const total = counts.reduce((a, b) => a + b, 0);
  const peak = counts.reduce((a, b) => Math.max(a, b), 0);

  const night = isNightlife(businessType);
  let hours: boolean[];
  if (total >= MIN_ORDERS_FOR_PLAN && peak > 0) {
    // 5% del pico: las horas de cola (un par de pedidos) no cuentan.
    const threshold = Math.max(2, peak * 0.05);
    hours = fillSingleHoles(counts.map((n) => n >= threshold));
    // Un bar puede tener pocos pedidos de madrugada; su ventana se suma.
    if (night) hours = hours.map((on, h) => on || nightlifeHours()[h]);
  } else if (night) {
    // Sin datos no se asume horario comercial: un club no abre a las 9 am.
    hours = nightlifeHours();
  } else {
    hours = defaultHours();
  }

  return padOneHour(hours);
}

export function isHot(now: Date, plans: TenantPlan[]): boolean {
  return plans.some((plan) => plan.hours[localHour(now, plan.timezone)]);
}

export function hotSlugs(now: Date, plans: TenantPlan[]): string[] {
  return plans
    .filter((plan) => plan.hours[localHour(now, plan.timezone)])
    .map((plan) => plan.slug);
}

export function desiredSeconds(now: Date, plans: TenantPlan[]): number {
  if (plans.length === 0) return HOT_SECONDS;
  return isHot(now, plans) ? HOT_SECONDS : COLD_SECONDS;
}

/** Primer instante en que cambia el estado (para despertar justo en el borde). */
export function nextBoundary(now: Date, plans: TenantPlan[], stepMs = 60_000): Date | null {
  const current = isHot(now, plans);
  const limit = now.getTime() + 26 * 60 * 60_000;
  for (let t = now.getTime() + stepMs; t <= limit; t += stepMs) {
    const candidate = new Date(t);
    if (isHot(candidate, plans) !== current) return candidate;
  }
  return null;
}

// ─── Plan desde la base ───────────────────────────────────────────────────────

type Db = { execute: (query: any) => Promise<unknown> };

function rowsOf(res: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(res)) return res as Array<Record<string, unknown>>;
  const r = res as { rows?: Array<Record<string, unknown>> };
  return r?.rows ?? [];
}

/**
 * Negocios con su histograma de pedidos por hora local. El timestamp se guarda
 * en UTC, así que se convierte explícitamente antes de aplicar la zona.
 */
export async function loadPlan(restaurantDb: Db): Promise<TenantPlan[]> {
  const { sql } = await import("drizzle-orm");

  const restaurants = rowsOf(
    await restaurantDb.execute(
      sql`select "slug", "timezone", "businessType" from "restaurants"`,
    ),
  );
  const hist = rowsOf(
    await restaurantDb.execute(
      sql`select r."slug" as slug,
                 extract(hour from ((o."createdAt" at time zone 'UTC') at time zone r."timezone"))::int as h,
                 count(*)::int as n
            from "restaurants" r
            join "branches" b on b."restaurantId" = r.id
            join "orders" o on o."branchId" = b.id
           where o."createdAt" > now() - interval '45 days' and o."isTest" = false
           group by 1, 2`,
    ),
  );

  const counts = new Map<string, number[]>();
  for (const row of hist) {
    const slug = String(row.slug);
    const hour = Number(row.h);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    if (!counts.has(slug)) counts.set(slug, Array(24).fill(0));
    counts.get(slug)![hour] += Number(row.n ?? 0);
  }

  return restaurants.map((row) => {
    const slug = String(row.slug);
    const businessType = String(row.businessType ?? "restaurant");
    const series = counts.get(slug) ?? Array(24).fill(0);
    const orders = series.reduce((a, b) => a + b, 0);
    const source: TenantPlan["source"] =
      orders >= MIN_ORDERS_FOR_PLAN ? "orders" : isNightlife(businessType) ? "nightlife" : "default";
    return {
      slug,
      timezone: String(row.timezone ?? "America/Mexico_City"),
      businessType,
      hours: planHours(series, businessType),
      source,
      orders,
    };
  });
}

// ─── Aplicación ───────────────────────────────────────────────────────────────

let planCache: { at: number; plans: TenantPlan[] } | null = null;
let nextBoundaryMs: number | null = null;
let hotNow: boolean | null = null;
let lastApplied: { seconds: number; at: number; reason: string } | null = null;

/**
 * Piso real de suspensión del plan. En Launch es 300 s: Neon rechaza 60/120/180
 * con "suspend interval is too short for your plan". Se aprende del rechazo en
 * vez de asumirlo, porque el día que el proyecto suba de plan empieza a aplicar
 * el valor barato sin tocar código.
 */
let planFloorSeconds: number | null = null;

/** Próximo borde conocido, para que el planificador despierte justo ahí. */
export function nextSuspendBoundaryAtMs(): number | null {
  return nextBoundaryMs;
}

/** ¿Hay algún negocio en su ventana ahora? `null` = todavía no hay plan. */
export function isHotNow(): boolean | null {
  return hotNow;
}

export function lastSuspendPolicy(): { seconds: number; at: number; reason: string } | null {
  return lastApplied;
}

export function suspendPlanFloor(): number | null {
  return planFloorSeconds;
}

async function getPlan(restaurantDb: Db, force = false): Promise<TenantPlan[]> {
  if (!force && planCache && Date.now() - planCache.at < PLAN_TTL_MS) return planCache.plans;
  const plans = await loadPlan(restaurantDb);
  planCache = { at: Date.now(), plans };
  return plans;
}

/**
 * Ajusta `suspend_timeout_seconds` a la ventana del momento y deja el borde
 * calculado para el planificador. Devuelve un resumen legible; nunca lanza.
 */
export async function applySuspendPolicy(restaurantDb: Db, now: Date = new Date()): Promise<string> {
  if (!neonConfigured()) return "sin NEON_API_KEY/NEON_PROJECT_ID";

  let plans: TenantPlan[];
  try {
    plans = await getPlan(restaurantDb);
  } catch (e) {
    return `sin plan: ${e instanceof Error ? e.message.slice(0, 120) : "error"}`;
  }
  if (plans.length === 0) return "sin negocios: no cambio nada";

  const hot = isHot(now, plans);
  const open = hotSlugs(now, plans);
  const reason = open.length ? `abierto: ${open.join(",")}` : "todos cerrados";
  const wanted = hot ? HOT_SECONDS : COLD_SECONDS;
  const effective = Math.max(wanted, planFloorSeconds ?? COLD_SECONDS);

  hotNow = hot;
  const boundary = nextBoundary(now, plans);
  nextBoundaryMs = boundary ? boundary.getTime() : null;

  const endpoint = await getNeonEndpoint(true);
  if (!endpoint) return `sin endpoint (deseado ${wanted}s)`;

  if (endpoint.suspendSeconds === effective) {
    lastApplied = { seconds: effective, at: Date.now(), reason };
    const floorNote = planFloorSeconds ? ` · piso del plan ${planFloorSeconds}s` : "";
    return `${effective}s sin cambio (${reason})${floorNote}`;
  }

  const result = await setNeonSuspendSeconds(endpoint.id, effective);
  if (result.ok) {
    lastApplied = { seconds: effective, at: Date.now(), reason };
    return `${endpoint.suspendSeconds}s → ${effective}s (${reason})`;
  }

  // El plan no permite bajar del piso: se fija el piso, se vuelve a 300 y no se
  // reintenta en cada ciclo (un ciclo no debe gastar la cuota en un 412).
  if (result.planFloor) {
    planFloorSeconds = HOT_SECONDS;
    const restore = await setNeonSuspendSeconds(endpoint.id, HOT_SECONDS);
    lastApplied = { seconds: HOT_SECONDS, at: Date.now(), reason };
    return `${wanted}s rechazado por el plan (piso ${HOT_SECONDS}s); restaurar 300s: ${restore.ok ? "ok" : restore.detail}`;
  }

  return `PATCH falló: ${result.detail} (deseado ${effective}s)`;
}

/** Solo para pruebas: reinicia el estado del módulo. */
export function resetSuspendState(): void {
  planCache = null;
  nextBoundaryMs = null;
  hotNow = null;
  planFloorSeconds = null;
  lastApplied = null;
}

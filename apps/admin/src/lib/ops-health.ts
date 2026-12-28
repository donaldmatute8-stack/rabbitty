import { AwsClient } from "aws4fetch";
import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { sendOpsTelegram, telegramCheck } from "./ops-telegram";
import { getNeonEndpoint, neonConfigured } from "./ops-neon";
import { isGodAdminIdentity } from "@rabbitty/api/services/god2fa";
import { admin2faEnforced } from "./admin2fa";

/**
 * ── Invariantes operativos ("¿el negocio se está moviendo?") ────────────────
 *
 * Sin Sentry, esta es la capa que avisa ANTES que el comercio. No mide "¿el
 * sitio responde?" (eso lo ve cualquiera) sino cosas que solo pueden fallar si
 * algo se rompió: cero cobros con caja abierta, respaldos que dejaron de correr,
 * outbox atascado.
 *
 * Reglas de diseño:
 * - Un invariante tiene 3 estados: ok / warn / critical.
 * - Solo se avisa cuando el estado CAMBIA (o cada 6 h si sigue roto). Sin esto,
 *   un cron cada 15 min genera 96 correos al día y nadie los lee.
 * - Todo se guarda en `ops_health_snapshots` (histórico) y `ops_alert_state`
 *   (estado actual). La alerta por correo es best-effort: si falla el envío, el
 *   registro queda igual y el cron no se cae.
 */

export type InvariantStatus = "ok" | "warn" | "critical";

export type Invariant = {
  metric: string;
  value: number | null;
  status: InvariantStatus;
  detail?: string;
};

/** Cualquier cliente Drizzle con `execute` (postgres-js en este proyecto). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { execute: (query: any) => Promise<unknown> };

const MINUTE = 60_000;

/**
 * Cuentas founder exentas de las alertas de TOTP/2FA de tenant (son la misma
 * persona: Marco). Se pueden agregar más con OPS_2FA_EXEMPT_EMAILS.
 */
function isFounder2faExempt(email?: string | null): boolean {
  const e = (email || "").trim().toLowerCase();
  if (!e) return false;
  if (isGodAdminIdentity(e)) return true;
  const extra = (process.env.OPS_2FA_EXEMPT_EMAILS || "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  return ["mistaco@protonmail.com", ...extra].includes(e);
}

/** Hora local del negocio (mismo criterio que el resto de los reportes). */
function businessHour(tz = process.env.BUSINESS_TZ || "America/Mexico_City"): number {
  try {
    return Number(
      new Intl.DateTimeFormat("en-CA", { timeZone: tz, hour: "2-digit", hour12: false }).format(new Date()),
    );
  } catch {
    return new Date().getUTCHours();
  }
}

/** ¿Estamos en horario en que debería haber movimiento? 09:00–22:00 local. */
function inBusinessHours() {
  const h = businessHour();
  return h >= 9 && h < 22;
}

async function scalar(db: Db, query: unknown): Promise<number> {
  const res = (await db.execute(query)) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
  const rows = Array.isArray(res) ? res : res.rows ?? [];
  const first = rows[0] ?? {};
  const value = Object.values(first)[0];
  return Number(value ?? 0);
}

/**
 * Último respaldo en el bucket: si el cron de respaldos deja de correr, esto lo
 * delata aunque GitHub Actions no avise.
 */
export async function backupAgeHours(): Promise<number | null> {
  const endpoint = process.env.BACKUP_S3_ENDPOINT;
  const bucket = process.env.BACKUP_S3_BUCKET;
  const accessKeyId = process.env.BACKUP_S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.BACKUP_S3_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) return null;

  try {
    const aws = new AwsClient({
      accessKeyId,
      secretAccessKey,
      region: process.env.BACKUP_S3_REGION || "auto",
      service: "s3",
    });
    const host = new URL(endpoint).host;
    const url = `https://${bucket}.${host}/?list-type=2&prefix=${encodeURIComponent("db/restaurant/6h/")}&max-keys=1000`;
    const res = await aws.fetch(url);
    if (!res.ok) return null;
    const xml = await res.text();
    const stamps = [...xml.matchAll(/<LastModified>([\s\S]*?)<\/LastModified>/g)].map((m) => new Date(m[1]).getTime());
    if (stamps.length === 0) return null;
    const newest = Math.max(...stamps);
    return (Date.now() - newest) / 3_600_000;
  } catch {
    return null;
  }
}

/**
 * ── App del cliente: ¿su configuración está completa? ──
 *
 * Nació del incidente del 17-nov-2026: el runtime de Vercel se quedó sin URL de
 * base para el lado restaurante y el pedido del cliente falló durante horas sin
 * que nada avisara. Admin no podía detectarlo porque *su* conexión estaba bien.
 *
 * Se consulta `/api/health?config=1`, que sólo comprueba que las variables
 * resuelvan: **cero queries**, así que el chequeo no despierta ni consume la
 * base. Dos intentos separados para no gritar por el 503 típico de un deploy.
 */
export async function clientAppConfigInvariant(): Promise<Invariant> {
  const url = process.env.APP_HEALTH_URL || "https://app.rabbitty.me/api/health?config=1";
  const metric = "app_cliente_config";
  let lastDetail = "sin respuesta";

  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
    const t0 = Date.now();
    try {
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
      const body = (await res.json().catch(() => null)) as
        | { status?: string; checks?: Record<string, { error?: string }> }
        | null;
      const ms = Date.now() - t0;
      const broken = Object.entries(body?.checks ?? {})
        .filter(([, c]) => c?.error)
        .map(([name, c]) => `${name}:${c.error}`);

      if (res.ok && body?.status === "ok") {
        return { metric, value: ms, status: ms > 2500 ? "warn" : "ok", detail: `${ms} ms` };
      }
      lastDetail = broken.length > 0 ? broken.join(", ") : `HTTP ${res.status}`;
    } catch (e) {
      lastDetail = e instanceof Error ? e.message.slice(0, 160) : "error de red";
    }
  }

  return { metric, value: null, status: "critical", detail: lastDetail };
}

function rowsOf(res: unknown): Record<string, unknown>[] {
  if (Array.isArray(res)) return res as Record<string, unknown>[];
  const maybe = res as { rows?: Record<string, unknown>[] };
  return Array.isArray(maybe?.rows) ? maybe.rows : [];
}

/**
 * Sucursales de negocios sandbox/archivados: sus cajas y ventas no deben
 * disparar invariantes de producción (Ka13 quedó abierto desde oct-2026).
 * Si la consulta falla, devuelve vacío para no romper el chequeo.
 */
async function excludedBranchFilters(
  restaurantDb: Db,
  coreDb: Db,
): Promise<{ branch: string; payment: string }> {
  const empty = { branch: "", payment: "" };
  try {
    const excluded = rowsOf(
      await coreDb.execute(
        sql.raw(`select "id" from "ownedBusinesses" where "sandbox" = true or "status" = 'ARCHIVED'`),
      ),
    );
    const businessIds = excluded
      .map((r) => String(r.id ?? ""))
      .filter((id) => /^[A-Za-z0-9_-]{1,80}$/.test(id));
    if (businessIds.length === 0) return empty;

    const branches = rowsOf(
      await restaurantDb.execute(
        sql.raw(`select br."id" from "branches" br
                 join "restaurants" r on r."id" = br."restaurantId"
                 where r."businessId" in (${businessIds.map((id) => `'${id}'`).join(",")})`),
      ),
    );
    // Los branchId legacy pueden ser `br_ka13_...`, no UUID.
    const branchIds = branches
      .map((r) => String(r.id ?? ""))
      .filter((id) => /^[A-Za-z0-9_-]{1,80}$/.test(id));
    if (branchIds.length === 0) return empty;
    const inList = branchIds.map((id) => `'${id}'`).join(",");
    return {
      branch: ` and "branchId" not in (${inList})`,
      // payments no tiene branchId: se excluye por la orden.
      payment: ` and "orderId" not in (select "id" from "orders" where "branchId" in (${inList}))`,
    };
  } catch (e) {
    console.warn("[ops-health] no pude excluir sandbox/archivados:", e instanceof Error ? e.message : e);
    return empty;
  }
}

export async function collectInvariants({
  restaurantDb,
  coreDb,
}: {
  restaurantDb: Db;
  coreDb: Db;
}): Promise<Invariant[]> {
  const out: Invariant[] = [];
  const branchFilters = await excludedBranchFilters(restaurantDb, coreDb);

  // ── 0. Configuración de la app del cliente (Vercel) ──
  // Se consulta el endpoint en modo `config`: valida que las variables de
  // entorno resuelvan sin ejecutar ni una query, así que vigilar la app no
  // añade tráfico a la base. Corre dentro del mismo invariante de cada 15 min
  // (ops-scheduler), sin cron nuevo.
  out.push(await clientAppConfigInvariant());

  // ── 0b. Tienda: productos publicados que se quedaron sin existencias ──
  // Las existencias no se guardan en el producto: se derivan de la receta contra
  // `inventory_items` (misma fuente que descuenta el POS y la app). Se avisa sólo
  // cuando hay algo publicado y agotado; si se agotó TODO, es crítico.
  try {
    const res = (await restaurantDb.execute(sql.raw(`
      WITH RECURSIVE req AS (
        SELECT mi."menuItemId" AS root_id, mi."inventoryItemId" AS inv_id,
               mi."subRecipeId" AS sub_id, mi."quantityRequired"::numeric AS qty, 0 AS depth
        FROM "menu_item_ingredients" mi
        JOIN "menu_items" p ON p.id = mi."menuItemId"
        WHERE p."kind" = 'PRODUCT' AND p."isAvailable" = true AND p."isActive" = true
        UNION ALL
        SELECT r.root_id, mi."inventoryItemId", mi."subRecipeId",
               (r.qty * mi."quantityRequired")::numeric, r.depth + 1
        FROM req r
        JOIN "menu_item_ingredients" mi ON mi."menuItemId" = r.sub_id
        WHERE r.sub_id IS NOT NULL AND r.depth < 6
      ),
      stock AS (
        SELECT r.root_id, MIN(FLOOR(ii.stock / NULLIF(r.qty, 0))) AS disponible
        FROM req r JOIN "inventory_items" ii ON ii.id = r.inv_id
        WHERE r.inv_id IS NOT NULL AND r.qty > 0
        GROUP BY r.root_id
      )
      SELECT
        (SELECT COUNT(*)::int FROM "menu_items" WHERE "kind" = 'PRODUCT' AND "isAvailable" = true AND "isActive" = true) AS publicados,
        (SELECT COUNT(*)::int FROM stock WHERE disponible <= 0) AS agotados
    `))) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
    const row = (Array.isArray(res) ? res : res.rows ?? [])[0] ?? {};
    const publicados = Number(row.publicados ?? 0);
    const agotados = Number(row.agotados ?? 0);
    if (publicados > 0) {
      out.push({
        metric: "tienda_agotados",
        value: agotados,
        status: agotados === 0 ? "ok" : agotados >= publicados ? "critical" : "warn",
        detail:
          agotados === 0
            ? `${publicados} publicados`
            : `${agotados} de ${publicados} publicados sin existencias`,
      });
    }
  } catch (e) {
    // Si la tabla aún no existe (migración pendiente) no se rompe el chequeo.
    out.push({
      metric: "tienda_agotados",
      value: null,
      status: "warn",
      detail: e instanceof Error ? e.message.slice(0, 120) : "sin datos",
    });
  }

  // ── 1. Base de datos alcanzable ──
  for (const [name, db] of [
    ["db_restaurant", restaurantDb],
    ["db_core", coreDb],
  ] as const) {
    const t0 = Date.now();
    try {
      await db.execute(sql.raw("select 1"));
      const ms = Date.now() - t0;
      out.push({
        metric: name,
        value: ms,
        status: ms > 500 ? "warn" : "ok",
        detail: `${ms} ms`,
      });
    } catch (e) {
      out.push({
        metric: name,
        value: null,
        status: "critical",
        detail: e instanceof Error ? e.message.slice(0, 200) : "sin conexión",
      });
    }
  }

  // ── 1b. Tamaño, conexiones y libro (D2.1) ──
  try {
    const sizeMb = await scalar(restaurantDb, sql.raw(`select (pg_database_size(current_database())/1048576)::int`));
    out.push({
      metric: "db_size_mb",
      value: sizeMb,
      status: sizeMb > 450 ? "critical" : sizeMb > 300 ? "warn" : "ok",
      detail: `${sizeMb} MB`,
    });
  } catch (e) {
    out.push({ metric: "db_size_mb", value: null, status: "warn", detail: e instanceof Error ? e.message.slice(0, 120) : "sin datos" });
  }

  try {
    const conns = await scalar(
      restaurantDb,
      sql.raw(`select count(*)::int from pg_stat_activity where datname = current_database()`),
    );
    out.push({
      metric: "db_connections",
      value: conns,
      status: conns > 95 ? "critical" : conns > 70 ? "warn" : "ok",
      detail: `${conns} conexiones`,
    });
  } catch (e) {
    out.push({ metric: "db_connections", value: null, status: "warn", detail: e instanceof Error ? e.message.slice(0, 120) : "sin datos" });
  }

  try {
    const gap = await scalar(
      restaurantDb,
      sql.raw(`select (
        (select count(*) from "orders" o
          where o."createdAt" > now() - interval '7 days' and o."bunzReward" > 0
            and not exists (select 1 from "bunz_ledger_entries" l
              where l."refId" = o.id and l.direction = 'debit' and l."refType" = 'reward'
                and abs(l.amount - o."bunzReward") < 0.01))
        + (select count(*) from "orders" o
          where o."createdAt" > now() - interval '7 days' and o."bunzPaid" > 0
            and not exists (select 1 from "bunz_ledger_entries" l
              where l."refId" = o.id and l.direction = 'debit' and l."refType" = 'redemption'
                and abs(l.amount - o."bunzPaid") < 0.01))
      )::int`),
    );
    out.push({
      metric: "ledger_gap_7d",
      value: gap,
      status: gap > 0 ? "warn" : "ok",
      detail: gap > 0 ? `${gap} orden(es) con Bunz sin asiento` : "libro cuadrado",
    });
  } catch (e) {
    out.push({ metric: "ledger_gap_7d", value: null, status: "warn", detail: e instanceof Error ? e.message.slice(0, 120) : "sin datos" });
  }

  // ── 1c. Seguridad ──
  // El gate para admins de tenant existe y se activa con ADMIN_2FA_ENFORCE=1.
  // Las cuentas founder exentas no cuentan como admins de tenant pendientes.
  const tenant2fa = admin2faEnforced();
  let nonExemptAdmins = 0;
  try {
    const adminRows = (await coreDb.execute(sql.raw(`
      select "email" from "users"
      where role = 'ADMIN' and "email" is not null and "email" <> ''
    `))) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
    const rows = Array.isArray(adminRows) ? adminRows : adminRows.rows ?? [];
    nonExemptAdmins = rows
      .map((r) => String(r.email ?? "").toLowerCase())
      .filter((e) => !isFounder2faExempt(e)).length;
  } catch {
    nonExemptAdmins = 0;
  }
  out.push({
    metric: "admin_2fa",
    value: tenant2fa ? 1 : 0,
    status: tenant2fa || nonExemptAdmins === 0 ? "ok" : "warn",
    detail: tenant2fa
      ? "gate de 2FA activo para admins de tenant"
      : nonExemptAdmins === 0
        ? "sin admins de tenant fuera de cuentas founder (exentas)"
        : `gate de 2FA listo pero desactivado para ${nonExemptAdmins} admin(s) de tenant (ADMIN_2FA_ENFORCE=1)`,
  });

  const tg = await telegramCheck();
  out.push({
    metric: "telegram_bot",
    value: tg.ok ? 1 : 0,
    status: tg.ok ? "ok" : "warn",
    detail: tg.ok ? tg.detail : `sin canal: ${tg.detail}`,
  });

  try {
    const oldSessions = await scalar(
      coreDb,
      sql.raw(`select count(*)::int from "webSessions" where "expiresAt" < now() - interval '7 days'`),
    );
    out.push({
      metric: "sessions_old",
      value: oldSessions,
      status: oldSessions > 0 ? "warn" : "ok",
      detail: oldSessions > 0 ? `${oldSessions} sesiones viejas sin limpiar` : "ninguna",
    });
  } catch (e) {
    out.push({ metric: "sessions_old", value: null, status: "warn", detail: e instanceof Error ? e.message.slice(0, 120) : "sin datos" });
  }

  // ── 1d. Seguridad de cuentas ──
  try {
    const raw = (await coreDb.execute(sql.raw(`
      select "email" from "users"
      where role = 'ADMIN' and ("totpEnabled" is not true)
      order by "email" nulls last
    `))) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
    const rows = Array.isArray(raw) ? raw : raw.rows ?? [];
    // El God Admin autentica contra GOD_ADMIN_TOTP_SECRET (env), no contra
    // users.totpEnabled: no es un admin sin TOTP, es otro mecanismo.
    const real = rows
      .map((r) => String(r.email ?? ""))
      .filter((email) => Boolean(email) && !isFounder2faExempt(email));
    const ghosts = rows.length - rows.map((r) => String(r.email ?? "")).filter(Boolean).length;
    out.push({
      metric: "admin_totp_missing",
      value: real.length,
      // La cuenta fantasma (ADMIN sin correo) sigue siendo un problema aunque no
      // tenga email que listar: no puede recibir OTP ni verificar 2FA.
      status: real.length > 0 || ghosts > 0 ? "warn" : "ok",
      detail:
        real.length > 0
          ? real.join(", ") + (ghosts > 0 ? ` (+${ghosts} cuenta sin correo)` : "")
          : ghosts > 0
            ? `${ghosts} cuenta(s) ADMIN sin correo`
            : "todos con TOTP",
    });
  } catch (e) {
    out.push({ metric: "admin_totp_missing", value: null, status: "warn", detail: e instanceof Error ? e.message.slice(0, 120) : "sin datos" });
  }

  try {
    const ips = await scalar(
      coreDb,
      sql.raw(`
        with recent as (
          select distinct "ipAddress" from "webSessions"
          where "createdAt" > now() - interval '24 hours' and audience = 'admin' and "ipAddress" is not null
        ), prior as (
          select distinct "ipAddress" from "webSessions"
          where "createdAt" between now() - interval '31 days' and now() - interval '24 hours'
            and audience = 'admin' and "ipAddress" is not null
        )
        select count(*)::int from recent r
        where not exists (select 1 from prior p where p."ipAddress" = r."ipAddress")
      `),
    );
    out.push({
      metric: "admin_new_ips_24h",
      value: ips,
      status: ips > 2 ? "warn" : "ok",
      detail: `${ips} IP(s) nuevas en sesiones de admin`,
    });
  } catch (e) {
    out.push({ metric: "admin_new_ips_24h", value: null, status: "warn", detail: e instanceof Error ? e.message.slice(0, 120) : "sin datos" });
  }

  // ── 1e. Infra: app, mantenimiento y Neon ──
  try {
    const base = process.env.RABBITTY_MINIAPP_URL;
    if (!base) {
      out.push({ metric: "app_health", value: null, status: "warn", detail: "sin RABBITTY_MINIAPP_URL" });
    } else {
      const t0 = Date.now();
      const res = await fetch(`${base.replace(/\/$/, "")}/api/health`, {
        signal: AbortSignal.timeout(8_000),
      });
      const ms = Date.now() - t0;
      const body = (await res.json().catch(() => ({}))) as { status?: string };
      out.push({
        metric: "app_health",
        value: ms,
        status: res.ok && body.status !== "degraded" ? (ms > 2000 ? "warn" : "ok") : "critical",
        detail: `HTTP ${res.status} · ${body.status ?? "?"} · ${ms} ms`,
      });
    }
  } catch (e) {
    out.push({ metric: "app_health", value: null, status: "critical", detail: e instanceof Error ? e.message.slice(0, 120) : "sin respuesta" });
  }

  try {
    const raw = (await coreDb.execute(sql.raw(`
      select coalesce(extract(epoch from (now() - max("createdAt")))/3600, -1)::int as hours
      from "auditEntries" where action = 'MAINTENANCE_RUN'
    `))) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
    const rows = Array.isArray(raw) ? raw : raw.rows ?? [];
    const hours = Number(rows[0]?.hours ?? -1);
    out.push({
      metric: "maintenance_age_hours",
      value: hours >= 0 ? hours : null,
      status: hours < 0 ? "warn" : hours > 50 ? "critical" : hours > 26 ? "warn" : "ok",
      detail: hours < 0 ? "sin registro de mantenimiento" : `último hace ${hours} h`,
    });
  } catch (e) {
    out.push({ metric: "maintenance_age_hours", value: null, status: "warn", detail: e instanceof Error ? e.message.slice(0, 120) : "sin datos" });
  }

  if (!neonConfigured()) {
    out.push({ metric: "neon_config", value: null, status: "warn", detail: "sin NEON_API_KEY/NEON_PROJECT_ID" });
  } else {
    const ep = await getNeonEndpoint();
    if (!ep) {
      out.push({ metric: "neon_config", value: null, status: "warn", detail: "no pude leer el endpoint" });
    } else {
      const bad = ep.suspendSeconds !== 300 || ep.maxCu > 2;
      out.push({
        metric: "neon_config",
        value: ep.maxCu,
        status: bad ? "warn" : "ok",
        detail: `${ep.state} · suspend ${ep.suspendSeconds}s · max ${ep.maxCu} CU`,
      });
    }
  }

  // ── 2. Turnos de caja abiertos (y turnos olvidados) ──
  const openShifts = await scalar(
    restaurantDb,
    sql.raw(`select count(*)::int from "cash_shifts" where "status" = 'OPEN'${branchFilters.branch}`),
  );
  // Un turno abierto desde hace días es basura de datos, no una caída: se avisa
  // como warn para que alguien lo cierre, sin gritar.
  let staleShifts = 0;
  let staleShiftDetail = "ninguno";
  try {
    const raw = (await restaurantDb.execute(sql.raw(`
      select b."name" as branch, s."openedAt",
             extract(day from now() - s."openedAt")::int as days
      from "cash_shifts" s
      join "branches" b on b.id = s."branchId"
      where s."status" = 'OPEN' and s."openedAt" < now() - interval '24 hours'${branchFilters.branch}
      order by s."openedAt" limit 4
    `))) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
    const rows = Array.isArray(raw) ? raw : raw.rows ?? [];
    staleShifts = rows.length;
    if (rows.length > 0) {
      staleShiftDetail = rows
        .map((r) => `${String(r.branch)}: ${Number(r.days)} día(s) abierto`)
        .join(" · ");
    }
  } catch (e) {
    staleShiftDetail = e instanceof Error ? e.message.slice(0, 120) : "sin datos";
  }
  out.push({
    metric: "open_cash_shifts",
    value: openShifts,
    status: "ok",
    detail: `${openShifts} turno(s) abiertos · ${staleShifts} con más de 24 h`,
  });
  out.push({
    metric: "stale_cash_shifts",
    value: staleShifts,
    // Informativo: el cierre de caja lo opera el negocio; no paga al fundador.
    status: "ok",
    detail: staleShifts > 0 ? `informativo (tenant): ${staleShiftDetail}` : "ninguno",
  });

  // ── 3. Movimiento de ventas ──
  //
  // Un café puede pasar una hora sin cobrar y estar perfectamente sano (hubo
  // ventas hace 90 min y la siguiente llega). Lo que NO es normal es tres horas
  // sin un solo cobro con la caja abierta en horario de operación.
  const payments1h = await scalar(
    restaurantDb,
    sql.raw(`select count(*)::int from "payments" where "createdAt" > now() - interval '60 minutes'${branchFilters.payment}`),
  );
  const payments3h = await scalar(
    restaurantDb,
    sql.raw(`select count(*)::int from "payments" where "createdAt" > now() - interval '180 minutes'${branchFilters.payment}`),
  );
  const orders1h = await scalar(
    restaurantDb,
    sql.raw(`select count(*)::int from "orders" where "createdAt" > now() - interval '60 minutes'${branchFilters.branch}`),
  );

  const business = inBusinessHours();
  let salesStatus: InvariantStatus = "ok";
  let salesDetail = `${payments1h} cobros en 60 min · ${payments3h} en 3 h · ${orders1h} órdenes en 60 min`;

  if (payments3h === 0 && business && openShifts > 0) {
    salesStatus = "critical";
    salesDetail = `caja abierta y 0 cobros en 3 horas (horario de operación)`;
  } else if (payments3h === 0 && business) {
    salesStatus = "warn";
    salesDetail = `sin cobros en 3 horas en horario de operación, sin caja abierta`;
  }

  // Informativo: las ventas del tenant son su contabilidad, no una alerta de plataforma.
  out.push({
    metric: "sales_recent",
    value: payments3h,
    status: "ok",
    detail: `informativo (tenant): ${salesStatus !== "ok" ? salesDetail : `${payments3h} cobros en 3 h`}`,
  });

  // ── 4. Outbox de notificaciones atascado ──
  const backlog = await scalar(
    coreDb,
    sql.raw(`select count(*)::int from "notifications_outbox" where "status" = 'QUEUED'`),
  );
  const oldestMinutes = await scalar(
    coreDb,
    sql.raw(
      `select COALESCE(EXTRACT(EPOCH FROM (now() - min("runAfter")))/60, 0)::int
         from "notifications_outbox" where "status" = 'QUEUED'`,
    ),
  );
  out.push({
    metric: "notifications_backlog",
    value: backlog,
    status: backlog > 500 || oldestMinutes > 120 ? "warn" : "ok",
    detail: `${backlog} en cola · la más vieja hace ${oldestMinutes} min`,
  });

  // ── 5. Frescura del respaldo ──
  const hours = await backupAgeHours();
  if (hours != null) {
    out.push({
      metric: "backup_age_hours",
      value: Math.round(hours * 10) / 10,
      status: hours > 12 ? "critical" : hours > 8 ? "warn" : "ok",
      detail: `último respaldo hace ${Math.round(hours * 10) / 10} h`,
    });
  }

  return out;
}

/** Envía el aviso por correo (Resend). Best-effort: nunca rompe la corrida. */
export async function sendOpsEmail(subject: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.OPS_ALERT_EMAIL;
  if (!key || !to) {
    console.warn("[ops-health] sin RESEND_API_KEY u OPS_ALERT_EMAIL: solo se registra");
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Rabbitty Ops <hola@rabbitty.me>",
        to: [to],
        subject,
        html,
      }),
    });
    return res.ok;
  } catch (e) {
    console.error("[ops-health] fallo enviando correo:", e);
    return false;
  }
}

export const OPS_REMINDER_MS = 6 * 60 * MINUTE;

/**
 * Ejecuta la revisión completa: recolecta, guarda foto, aplica dedupe y avisa.
 * Vive aquí (y no en la ruta) para que el planificador interno y el endpoint
 * de cron hagan EXACTAMENTE lo mismo.
 */
export async function runOpsHealthCheck({
  restaurantDb,
  coreDb,
}: {
  restaurantDb: Db;
  coreDb: Db;
}): Promise<{
  status: InvariantStatus;
  invariants: Invariant[];
  alerted: string[];
  emailed: boolean;
  telegramed: boolean;
}> {
  const invariants = await collectInvariants({ restaurantDb, coreDb });

  const esc = (v: string) => v.replace(/'/g, " ").slice(0, 300);
  const values = invariants
    .map(
      (i) =>
        `('${randomUUID()}','${i.metric}',${i.value ?? "null"},'${i.status}','${esc(i.detail ?? "")}')`,
    )
    .join(",");
  if (values) {
    await coreDb
      .execute(
        sql.raw(
          `insert into "ops_health_snapshots" ("id","metric","value","status","detail") values ${values}`,
        ),
      )
      .catch((e: unknown) => console.error("[ops-health] no se pudo guardar snapshot:", e));
  }

  const prevRes = (await coreDb
    .execute(sql.raw(`select "metric","status","lastAlertAt" from "ops_alert_state"`))
    .catch(() => ({ rows: [] }))) as { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
  const prevRows = Array.isArray(prevRes) ? prevRes : prevRes.rows ?? [];
  const prev = new Map(
    prevRows.map((r) => [
      String(r.metric),
      { status: String(r.status), lastAlertAt: r.lastAlertAt ? new Date(String(r.lastAlertAt)) : null },
    ]),
  );

  const toAlert: Invariant[] = [];
  const changedNow = new Set<string>();
  const now = Date.now();

  for (const inv of invariants) {
    const before = prev.get(inv.metric);
    const changed = before?.status !== inv.status;
    if (changed) changedNow.add(inv.metric);
    // Un crítico recuerda cada 6 h; un aviso, una vez al día.
    const reminderMs = inv.status === "critical" ? OPS_REMINDER_MS : 24 * 60 * MINUTE;
    const stillBroken =
      inv.status !== "ok" &&
      (!before?.lastAlertAt || now - before.lastAlertAt.getTime() > reminderMs);
    if (inv.status !== "ok" && (changed || stillBroken)) toAlert.push(inv);

    const lastAlertAt =
      inv.status !== "ok" && (changed || stillBroken) ? new Date() : before?.lastAlertAt ?? null;

    await coreDb
      .execute(
        sql.raw(
          `insert into "ops_alert_state" ("metric","status","lastAlertAt","lastOkAt","detail")
           values ('${inv.metric}','${inv.status}',` +
            `${lastAlertAt ? `'${lastAlertAt.toISOString()}'` : "null"},` +
            `${inv.status === "ok" ? "now()" : "null"},'${esc(inv.detail ?? "")}')
           on conflict ("metric") do update set
             "status" = excluded."status",
             "lastAlertAt" = excluded."lastAlertAt",
             "lastOkAt" = excluded."lastOkAt",
             "detail" = excluded."detail"`,
        ),
      )
      .catch((e: unknown) => console.error("[ops-health] no se pudo guardar estado:", e));
  }

  let emailed = false;
  if (toAlert.length > 0) {
    const critical = toAlert.filter((i) => i.status === "critical");
    const subject = `${critical.length > 0 ? "🔴" : "🟠"} Rabbitty ops: ${toAlert.map((i) => i.metric).join(", ")}`;
    const rows = toAlert
      .map(
        (i) =>
          `<tr><td style="padding:6px 10px;border-bottom:1px solid #eee"><b>${i.metric}</b></td>
           <td style="padding:6px 10px;border-bottom:1px solid #eee;color:${i.status === "critical" ? "#b91c1c" : "#b45309"}">${i.status}</td>
           <td style="padding:6px 10px;border-bottom:1px solid #eee">${i.detail ?? ""}</td></tr>`,
      )
      .join("");
    emailed = await sendOpsEmail(
      subject,
      `<div style="font-family:system-ui,sans-serif">
         <h2 style="margin:0 0 4px">Invariantes operativos</h2>
         <p style="color:#555;margin:0 0 12px">${new Date().toISOString()}</p>
         <table style="border-collapse:collapse;font-size:13px">${rows}</table>
         <p style="color:#777;font-size:12px;margin-top:14px">
           Revisa /api/health?strict=1 y el panel de Railway. Si el problema sigue, se reenviará cada 6 h.
         </p>
       </div>`,
    );
  }

  let telegramed = false;
  if (toAlert.length > 0) {
    const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const runbook: Record<string, string> = {
      db_restaurant: "curl -s https://app.rabbitty.me/api/health",
      db_core: "curl -s https://app.rabbitty.me/api/health",
      db_size_mb: "Neon → Usage / revisar retención",
      db_connections: "select count(*) from pg_stat_activity;",
      ledger_gap_7d: "node --import tsx Docs/OPS/herramientas/audit-bunz-ledger.ts --business <id>",
      notifications_backlog: "POST /api/cron/notifications-worker?limit=40",
      backup_age_hours: "revisar ops-scheduler y el bucket S3",
      sessions_old: "automático: cleanup_sessions borra las vencidas > 7 días; el planificador limpia > 1 día",
      admin_2fa: "activar ADMIN_2FA_ENFORCE=1 en rabbitty-admin y enrolar TOTP de admins de tenant",
      telegram_bot: "BotFather → token nuevo → Railway RABBITTYOPS_TELEGRAM_BOT_TOKEN",
      sales_recent: "revisar caja y cobros en 626",
      stale_cash_shifts: "cerrar turno abierto en el POS",
    };
    const labels: Record<string, string> = {
      app_cliente_config: "Configuración de la app",
      tienda_agotados: "Productos agotados",
      db_restaurant: "Base de datos (restaurant)",
      db_core: "Base de datos (core)",
      db_size_mb: "Tamaño de la base",
      db_connections: "Conexiones a la base",
      ledger_gap_7d: "Bunz sin asiento",
      admin_2fa: "2FA del admin",
      admin_totp_missing: "Admins sin TOTP",
      admin_new_ips_24h: "IPs nuevas de admin",
      sessions_old: "Sesiones viejas",
      notifications_backlog: "Notificaciones atascadas",
      backup_age_hours: "Respaldo atrasado",
      sales_recent: "Ventas sin movimiento",
      stale_cash_shifts: "Turno de caja abierto",
      open_cash_shifts: "Turnos abiertos",
      telegram_bot: "Canal de Telegram",
      maintenance_age_hours: "Mantenimiento atrasado",
      neon_config: "Configuración de Neon",
    };
    const open = invariants
      .filter((i) => i.status !== "ok")
      .sort((a, b) => (a.status === b.status ? 0 : a.status === "critical" ? -1 : 1));
    const fresh = changedNow;
    const icon = (st: string) => (st === "critical" ? "🔴" : "🟠");
    const lines = open.slice(0, 12).map((i) => {
      const hint = runbook[i.metric];
      const label = labels[i.metric] ?? i.metric;
      const isNew = fresh.has(i.metric) ? " · nuevo" : "";
      return `${icon(i.status)} <b>${label}</b>${isNew}\n   ${esc(i.detail ?? "")}${hint ? `\n   ↳ ${esc(hint)}` : ""}`;
    });
    const text = [
      `<b>Rabbitty Ops</b> · ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
      `${open.length} problema(s) abierto(s) · ${toAlert.length} nuevo(s) · ${open.filter((i) => i.status === "critical").length} crítica(s)`,
      "",
      ...lines,
      open.length > 12 ? `… y ${open.length - 12} más` : "",
      "",
      "Local: pnpm --filter @rabbitty/admin dev · /api/ops/status",
    ].join("\n");
    telegramed = await sendOpsTelegram(text);
  }

  return {
    status: invariants.some((i) => i.status === "critical")
      ? "critical"
      : invariants.some((i) => i.status === "warn")
        ? "warn"
        : "ok",
    invariants,
    alerted: toAlert.map((i) => i.metric),
    emailed,
    telegramed,
  };
}

import { sql } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";

/**
 * ── Criterios para abrir más allá de la beta ────────────────────────────────
 *
 * Evalúa evidencia real, no intenciones. El cron diario consulta esto y, la
 * primera vez que se cumple, avisa solo al fundador (email + push).
 */

const TARGET_LITE = 5;
const TARGET_CARD_PAYMENTS = 5;
const TARGET_APP_ORDER_626 = 1;
const BIZ_626 = "fb7f4847-920f-4482-8ae3-c810a20e75ad";
const BIZ_OWNER = "40134096-93a9-4b39-8cd2-24ff8fd45ba2"; // Ka13 (sandbox de Marco)

export type BetaCriterion = {
  id: string;
  label: string;
  ok: boolean;
  current: number;
  target: number;
  detail?: string;
};

export type BetaReadiness = {
  ready: boolean;
  criteria: BetaCriterion[];
  checkedAt: string;
};

async function count(db: any, query: any): Promise<number> {
  const rows = await db.execute(query);
  return Number(rows?.[0]?.n ?? 0);
}

export async function checkBetaReadiness(): Promise<BetaReadiness> {
  const core = getCoreDb();
  const restaurant = getRestaurantDb();

  const lite = await count(
    core,
    sql`select count(*)::int n from "ownedBusinesses"
        where "participationModel" = 'LITE' and status = 'APPROVED'`,
  );

  const cardPayments = await count(
    restaurant,
    sql`select count(*)::int n
        from payments p
        join orders o on o.id = p."orderId"
        join branches b on b.id = o."branchId"
        join restaurants r on r.id = b."restaurantId"
        join "ownedBusinesses" ob on ob.id = r."businessId"
        where ob."participationModel" = 'LITE'
          and p.status = 'COMPLETED'
          and p.method in ('CARD', 'STRIPE', 'TARJETA')`,
  );

  const appOrder626 = await count(
    restaurant,
    sql`select count(*)::int n
        from orders o
        join branches b on b.id = o."branchId"
        join restaurants r on r.id = b."restaurantId"
        where r."businessId" = ${BIZ_626}
          and o.channel = 'APP'
          and o.status in ('PAID', 'COMPLETED')`,
  );

  const totp = await count(
    core,
    sql`select count(*)::int n from users where "totpEnabled" = true`,
  );
  const twofaEnforced = process.env.ADMIN_2FA_ENFORCE === "1";

  const incidents = await count(
    core,
    sql`select count(*)::int n from ops_alert_state where lower(status) <> 'ok'`,
  );

  const criteria: BetaCriterion[] = [
    {
      id: "lite_approved",
      label: "Negocios LITE aprobados",
      ok: lite >= TARGET_LITE,
      current: lite,
      target: TARGET_LITE,
    },
    {
      id: "card_payments",
      label: "Cobros con tarjeta en LITE (Connect)",
      ok: cardPayments >= TARGET_CARD_PAYMENTS,
      current: cardPayments,
      target: TARGET_CARD_PAYMENTS,
    },
    {
      id: "app_order_626",
      label: "Pedidos de la app pagados en 626",
      ok: appOrder626 >= TARGET_APP_ORDER_626,
      current: appOrder626,
      target: TARGET_APP_ORDER_626,
    },
    {
      id: "twofa",
      label: "2FA activo para afiliados",
      ok: twofaEnforced && totp > 0,
      current: totp,
      target: 1,
      detail: twofaEnforced ? "flag encendido" : "ADMIN_2FA_ENFORCE apagado",
    },
    {
      id: "no_incidents",
      label: "Sin alertas abiertas (ops)",
      ok: incidents === 0,
      current: incidents,
      target: 0,
    },
  ];

  return {
    ready: criteria.every((c) => c.ok),
    criteria,
    checkedAt: new Date().toISOString(),
  };
}

/** Dueño al que se avisa: el fundador (Ka13), no el negocio beta. */
export async function getBetaOwner(): Promise<{ userId: string | null; email: string | null }> {
  const overrideId = process.env.BETA_NOTIFY_USER_ID || null;
  const overrideEmail = process.env.BETA_NOTIFY_EMAIL || null;
  if (overrideId && overrideEmail) return { userId: overrideId, email: overrideEmail };

  const core = getCoreDb();
  const rows = await core.execute(sql`
    select u.id as "userId", u.email
    from "ownedBusinesses" b join users u on u.id = b."ownerId"
    where b.id = ${BIZ_OWNER} limit 1
  `);
  const row = rows?.[0] as { userId?: string; email?: string } | undefined;
  return {
    userId: overrideId ?? row?.userId ?? null,
    email: overrideEmail ?? row?.email ?? null,
  };
}

export async function wasBetaNotified(days = 30): Promise<boolean> {
  const core = getCoreDb();
  const rows = await core.execute(sql`
    select 1 from "auditEntries"
    where action = 'BETA_READINESS_MET'
      and "createdAt" > now() - (${days} || ' days')::interval
    limit 1
  `);
  return Boolean(rows?.[0]);
}

export async function markBetaNotified(input: {
  userId: string | null;
  criteria: BetaCriterion[];
}): Promise<void> {
  const core = getCoreDb();
  await core.execute(sql`
    insert into "auditEntries" ("userId", action, resource, "resourceId", details)
    values (${input.userId}, 'BETA_READINESS_MET', 'beta', 'open-beyond-beta',
            ${JSON.stringify(input.criteria)})
  `);
}

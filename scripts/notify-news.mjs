#!/usr/bin/env node
/**
 * ── notify-news.mjs ── avisa una novedad ya publicada ────────────────────────
 *
 * Uso (Railway inyecta DB/Resend/CRON_SECRET):
 *   railway run -s rabbitty-admin -e production -- \
 *     node scripts/notify-news.mjs --slug 2-5-rabbitty-2-5-app-android-para-probar
 *
 * - Encola in-app/push para la audiencia del post (GENERAL/RABBITTER/BUSINESS).
 * - Si es GENERAL, manda email a los suscriptores confirmados de /updates.
 * - Dedupe: news_<slug>_<userId>; correrlo dos veces no duplica.
 * - `--email` con audience BUSINESS: envía correo a la cuenta del owner.
 */
import pg from 'pg';

const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f, d = null) => {
  const i = args.indexOf(f);
  if (i < 0) return d;
  const next = args[i + 1];
  return next && !next.startsWith('--') ? next : d;
};

const slug = String(val('--slug', '')).trim();
const noEmail = has('--no-email');
const emailBusiness = has('--email');
if (!slug) {
  console.error('✗ Falta --slug');
  process.exit(1);
}

const dbUrl = process.env.CORE_DATABASE_URL || process.env.RESTAURANT_DATABASE_URL;
const resendKey = process.env.RESEND_API_KEY;
if (!dbUrl) {
  console.error('✗ Falta CORE_DATABASE_URL');
  process.exit(1);
}

const c = new pg.Client({ connectionString: dbUrl, ssl: dbUrl.includes('localhost') ? undefined : { rejectUnauthorized: false } });
await c.connect();

const { rows: posts } = await c.query(
  `SELECT slug,title,summary,audience FROM "updatePosts" WHERE slug=$1 AND status='PUBLISHED' LIMIT 1`,
  [slug],
);
const post = posts[0];
if (!post) {
  console.error('✗ No existe una novedad publicada con ese slug');
  process.exit(1);
}
const audience = ['GENERAL', 'BUSINESS', 'RABBITTER'].includes(post.audience) ? post.audience : 'GENERAL';

let usersSql = `SELECT u."id" FROM "users" u WHERE COALESCE(u."sandbox",false)=false`;
if (audience === 'BUSINESS') {
  usersSql = `SELECT u."id" FROM "users" u
    JOIN "ownedBusinesses" b ON b."ownerId"=u."id"
    WHERE COALESCE(u."sandbox",false)=false AND b."status" IN ('APPROVED','VERIFIED')
    GROUP BY u."id"`;
} else if (audience === 'RABBITTER') {
  usersSql = `SELECT u."id" FROM "users" u
    WHERE COALESCE(u."sandbox",false)=false
      AND NOT EXISTS (
        SELECT 1 FROM "ownedBusinesses" b
         WHERE b."ownerId"=u."id" AND b."status" IN ('APPROVED','VERIFIED')
      )`;
}

const route = `/updates/${post.slug}`;
const enq = await c.query(
  `INSERT INTO "notifications_outbox"
    ("id","userId","type","title","message","route","data","dedupeKey","priority","runAfter")
   SELECT gen_random_uuid()::text, x."id", 'NEWS', $1, $2, $3,
          jsonb_build_object('channel','apns','audience',$4::text),
          'news_${post.slug}_' || x."id"::text, 'normal', now()
     FROM (${usersSql}) x
   ON CONFLICT ("dedupeKey") DO NOTHING`,
  [post.title, post.summary, route, audience],
);
console.log(`▸ ${audience} · avisos encolados: ${enq.rowCount}`);

if (!noEmail && audience === 'GENERAL' && resendKey) {
  const { rows: subs } = await c.query(
    `SELECT email,"unsubscribeToken" FROM "release_subscribers" WHERE status='CONFIRMED'`,
  );
  let sent = 0;
  for (const s of subs) {
    const unsub = `https://app.rabbitty.me/api/updates/unsubscribe?token=${encodeURIComponent(s.unsubscribeToken)}`;
    const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:#0A0314;padding:24px;color:#fff">
      <div style="max-width:560px;margin:0 auto;background:#130725;border:1px solid rgba(244,63,94,.35);border-radius:24px;padding:24px">
        <p style="margin:0;font-size:10px;letter-spacing:.25em;color:#F43F5E;font-weight:900">RABBITTY · NOVEDADES</p>
        <h1 style="margin:8px 0 0;font-size:21px">${post.title}</h1>
        <p style="margin:12px 0 18px;color:#CBD5E1;font-size:14px;line-height:1.6">${post.summary}</p>
        <a href="https://app.rabbitty.me${route}" style="display:block;text-align:center;background:#F43F5E;color:#fff;font-weight:800;font-size:13px;padding:13px;border-radius:12px;text-decoration:none">Leer la novedad</a>
        <p style="margin:18px 0 0;font-size:11px;color:#94A3B8">Recibes esto porque te suscribiste. <a href="${unsub}" style="color:#FF8FB8">Darme de baja</a>.</p>
      </div></div>`;
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'Rabbitty <hola@rabbitty.me>', to: [s.email], subject: post.title, html }),
    });
    if (r.ok) sent++;
    await new Promise((res) => setTimeout(res, 350));
  }
  console.log(`▸ Suscriptores: ${sent}/${subs.length} correos`);
  await c.query(`UPDATE "release_subscribers" SET "lastNotifiedAt"=now() WHERE status='CONFIRMED'`);
} else if (!noEmail && audience === 'GENERAL') {
  console.log('▸ Sin RESEND_API_KEY: no se enviaron correos de suscriptores');
}

// Email explícito para dueños de negocio (`--email`). BUSINESS no usa la
// lista de suscriptores de /updates; se manda a la cuenta del owner.
if (emailBusiness && audience === 'BUSINESS') {
  if (!resendKey) {
    console.log('▸ Sin RESEND_API_KEY: no se enviaron correos a negocios');
  } else {
    const { rows: owners } = await c.query(
      `SELECT DISTINCT u."email"
         FROM "users" u
         JOIN "ownedBusinesses" b ON b."ownerId" = u."id"
        WHERE COALESCE(u."sandbox", false) = false
          AND b."status" IN ('APPROVED','VERIFIED')
          AND u."email" IS NOT NULL
          AND btrim(u."email") <> ''`,
    );
    let sent = 0;
    let failed = 0;
    const url = `https://app.rabbitty.me${route}`;
    for (const o of owners) {
      const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:#0A0314;padding:24px;color:#fff">
        <div style="max-width:560px;margin:0 auto;background:#130725;border:1px solid rgba(244,63,94,.35);border-radius:24px;padding:24px">
          <p style="margin:0;font-size:10px;letter-spacing:.25em;color:#F43F5E;font-weight:900">RABBITTY · NEGOCIOS</p>
          <h1 style="margin:8px 0 0;font-size:21px">${post.title}</h1>
          <p style="margin:12px 0 18px;color:#CBD5E1;font-size:14px;line-height:1.6">${post.summary}</p>
          <a href="${url}" style="display:block;text-align:center;background:#F43F5E;color:#fff;font-weight:800;font-size:13px;padding:13px;border-radius:12px;text-decoration:none">Leer la actualización</a>
          <p style="margin:18px 0 0;font-size:11px;color:#94A3B8">Recibes este correo por tu cuenta de negocio en Rabbitty.</p>
        </div></div>`;
      try {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: 'Rabbitty <hola@rabbitty.me>',
            to: [o.email],
            subject: post.title,
            html,
          }),
        });
        if (r.ok) sent++;
        else failed++;
      } catch {
        failed++;
      }
      await new Promise((res) => setTimeout(res, 350));
    }
    console.log(`▸ Negocios: ${sent} correos · ${failed} fallidos`);
  }
}

const secret = process.env.CRON_SECRET;
if (secret && enq.rowCount > 0) {
  const r = await fetch('https://app.rabbitty.me/api/cron/notifications-worker?limit=100', {
    headers: { Authorization: `Bearer ${secret}` },
  });
  console.log(`▸ Worker de notificaciones: HTTP ${r.status}`);
}

await c.end();
console.log('✓ Listo');

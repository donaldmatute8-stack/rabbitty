#!/usr/bin/env node
/**
 * ── publish-release.mjs ── publica un build en /updates ──────────────────────
 *
 * Sube el APK al bucket privado (BACKUP_S3_*), inserta/actualiza `app_releases`
 * y (opcional) encola una notificación in-app/push/email para todos los
 * Rabbitter. La descarga la sirve el proxy:
 *   https://admin.rabbitty.me/api/releases/android/latest
 *
 * Uso (Railway inyecta las variables del servicio):
 *   railway run -s rabbitty-admin -e production -- \
 *     node scripts/publish-release.mjs --platform android --version 2.5 --build 22 \
 *       --file ~/rabbitty-builds/android-2.5-22/rabbitty-app-2.5-22.apk \
 *       --notes "Primera build Android 2.5..." --notify
 *
 *   railway run -s rabbitty-admin -e production -- \
 *     node scripts/publish-release.mjs --platform ios --version 2.5 --build 21 \
 *       --testflight-url "https://testflight.apple.com/join/HyY1eVSU" \
 *       --notes "iOS 2.5 en TestFlight" --notify
 *
 * Flags:
 *   --platform android|ios   (obligatorio)
 *   --version <x.y>          (obligatorio)
 *   --build <n>              (opcional)
 *   --file <apk>             Android: obligatorio
 *   --testflight-url <url>   iOS (legacy)
 *   --app-store-url <url>    iOS App Store
 *   --notes "..."            notas cortas para /updates
 *   --notify                 encola in-app + push + email (opt-in)
 *   --no-notify              no notifica
 *   --dry-run                no sube ni escribe
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import crypto from 'node:crypto';
import { AwsClient } from 'aws4fetch';
import pg from 'pg';

const args = process.argv.slice(2);
const has = (f) => args.includes(f);
const val = (f, d = null) => {
  const i = args.indexOf(f);
  if (i < 0) return d;
  const next = args[i + 1];
  return next && !next.startsWith('--') ? next : d;
};

const platform = String(val('--platform', '')).toLowerCase();
const version = String(val('--version', '')).trim();
const build = val('--build') ? Number(val('--build')) : null;
const file = val('--file');
const testflightUrl = val('--testflight-url');
const appStoreUrl = val('--app-store-url');
const notes = val('--notes');
const notify = has('--notify') && !has('--no-notify');
const dryRun = has('--dry-run');

if (!['android', 'ios'].includes(platform)) {
  console.error('✗ --platform debe ser android o ios');
  process.exit(1);
}
if (!version) {
  console.error('✗ Falta --version');
  process.exit(1);
}
if (platform === 'android' && !file) {
  console.error('✗ Android requiere --file <apk>');
  process.exit(1);
}
if (platform === 'ios' && !testflightUrl && !appStoreUrl) {
  console.error('✗ iOS requiere --app-store-url (o --testflight-url legacy)');
  process.exit(1);
}

const endpoint = process.env.BACKUP_S3_ENDPOINT;
const bucket = process.env.BACKUP_S3_BUCKET;
const accessKeyId = process.env.BACKUP_S3_ACCESS_KEY_ID;
const secretAccessKey = process.env.BACKUP_S3_SECRET_ACCESS_KEY;
const region = process.env.BACKUP_S3_REGION || 'auto';
const dbUrl =
  process.env.CORE_DATABASE_URL ||
  process.env.RESTAURANT_DATABASE_URL ||
  process.env.DATABASE_URL;

if (!dryRun && (!endpoint || !bucket || !accessKeyId || !secretAccessKey)) {
  console.error('✗ Faltan variables BACKUP_S3_*');
  process.exit(1);
}
if (!dryRun && !dbUrl) {
  console.error('✗ Falta CORE_DATABASE_URL');
  process.exit(1);
}

let s3Key = null;
let fileSize = null;
if (platform === 'android') {
  const buf = readFileSync(file);
  fileSize = buf.length;
  s3Key = `releases/android/rabbitty-${version}${build ? `-${build}` : ''}.apk`;
  console.log(`▸ APK: ${basename(file)} · ${(fileSize / 1024 / 1024).toFixed(1)} MB → ${s3Key}`);
  if (!dryRun) {
    const host = new URL(endpoint).host;
    const url = `https://${bucket}.${host}/${s3Key.split('/').map(encodeURIComponent).join('/')}`;
    const aws = new AwsClient({ accessKeyId, secretAccessKey, region, service: 's3' });
    const res = await aws.fetch(url, {
      method: 'PUT',
      body: new Uint8Array(buf),
      headers: {
        'content-type': 'application/vnd.android.package-archive',
        'content-length': String(fileSize),
      },
    });
    if (!res.ok) {
      console.error(`✗ S3 PUT ${res.status}: ${(await res.text()).slice(0, 300)}`);
      process.exit(1);
    }
    console.log('▸ APK subido a S3');
  }
}

const id = crypto.randomUUID();
const publishedAt = new Date().toISOString();
const notesText =
  notes ||
  (platform === 'android'
    ? `Android ${version}${build ? ` (${build})` : ''} disponible para instalar.`
    : `iOS ${version}${build ? ` (${build})` : ''} disponible en TestFlight.`);

if (dryRun) {
  console.log(JSON.stringify({ platform, version, build, s3Key, fileSize, testflightUrl, notes: notesText, id, notify }, null, 2));
  process.exit(0);
}

const client = new pg.Client({ connectionString: dbUrl, ssl: dbUrl.includes('localhost') ? undefined : { rejectUnauthorized: false } });
await client.connect();
try {
  const existing = await client.query(
    `SELECT id FROM "app_releases"
      WHERE "platform"=$1 AND "version"=$2 AND COALESCE("build",0)=COALESCE($3::int,0)
      LIMIT 1`,
    [platform, version, build],
  );

  if (existing.rows[0]?.id) {
    await client.query(
      `UPDATE "app_releases"
          SET "s3Key"=COALESCE($1,"s3Key"),
              "fileSize"=COALESCE($2,"fileSize"),
              "testflightUrl"=COALESCE($3,"testflightUrl"),
              "appStoreUrl"=COALESCE($4,"appStoreUrl"),
              "notes"=$5,
              "status"='PUBLISHED',
              "updatedAt"=now(),
              "publishedAt"=now()
        WHERE "id"=$6`,
      [s3Key, fileSize, testflightUrl, appStoreUrl, notesText, existing.rows[0].id],
    );
    console.log(`▸ Release actualizado (${platform} ${version}${build ? ` build ${build}` : ''})`);
  } else {
    await client.query(
      `INSERT INTO "app_releases"
        ("id","platform","version","build","notes","s3Key","fileSize","testflightUrl","appStoreUrl","status","publishedAt","createdAt","updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'PUBLISHED',$10,now(),now())`,
      [id, platform, version, build, notesText, s3Key, fileSize, testflightUrl, appStoreUrl, publishedAt],
    );
    console.log(`▸ Release creado (${platform} ${version}${build ? ` build ${build}` : ''})`);
  }

  if (notify) {
    const title = `Rabbitty ${version} ya está disponible`;
    // Aviso NEUTRO: el usuario puede tener iPhone y Android. El detalle por
    // plataforma vive en /updates, no en la notificación.
    const message = `La nueva versión de Rabbitty ya está disponible. Abre Novedades para descargar la versión de tu dispositivo.`;
    const dedupe = `release_${platform}_${version.replace(/[^0-9a-z]/gi, '_')}_${build ?? 0}`;

    const q = await client.query(
      `INSERT INTO "notifications_outbox"
        ("id","userId","type","title","message","route","data","dedupeKey","priority","runAfter")
       SELECT gen_random_uuid()::text, u."id", 'SYSTEM', $1, $2, '/updates',
              '{"channel":"apns"}'::jsonb, $3 || '_' || u."id"::text, 'normal', now()
         FROM "users" u
        WHERE COALESCE(u."sandbox", false) = false
       ON CONFLICT ("dedupeKey") DO NOTHING`,
      [title, message, dedupe],
    );
    const mail = await client.query(
      `SELECT COUNT(*)::int AS n FROM "users"
        WHERE COALESCE("sandbox", false)=false AND "emailNotifications"=true AND "email" IS NOT NULL AND btrim("email") <> ''`,
    );
    console.log(`▸ Avisos encolados: ${q.rowCount} · emails opt-in: ${mail.rows[0]?.n ?? 0}`);

    // ── Email a la lista pública de suscriptores (doble opt-in) ──
    try {
      const subs = await client.query(
        `SELECT email, "unsubscribeToken" FROM "release_subscribers" WHERE "status"='CONFIRMED' ORDER BY "createdAt" ASC`,
      );
      const resendKey = process.env.RESEND_API_KEY;
      if (subs.rows.length > 0 && resendKey) {
        const html = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#0A0314;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#fff">
<div style="max-width:580px;margin:0 auto;background:linear-gradient(180deg,#130725,#0A0314);border:1px solid rgba(244,63,94,.35);border-radius:24px;overflow:hidden">
  <div style="padding:26px 24px;border-bottom:1px solid rgba(255,255,255,.08);text-align:center"><p style="margin:0;font-size:11px;font-weight:900;letter-spacing:.25em;color:#F43F5E">RABBITTY</p><h1 style="margin:8px 0 0;font-size:21px;color:#fff">Rabbitty ${version} ya está disponible</h1></div>
  <div style="padding:26px 24px">
    <p style="font-size:14px;line-height:1.6;color:#CBD5E1;margin:0 0 12px">${notesText}</p>
    <div style="display:flex;flex-direction:column;gap:10px;margin:18px 0">
      <a href="https://apps.apple.com/mx/app/rabbitty/id6823055031" style="display:block;text-align:center;background:#F43F5E;color:#fff;font-weight:800;font-size:13px;padding:13px 18px;border-radius:12px;text-decoration:none">Abrir en el App Store (iOS)</a>
      <a href="https://admin.rabbitty.me/api/releases/android/latest" style="display:block;text-align:center;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16);color:#fff;font-weight:800;font-size:13px;padding:13px 18px;border-radius:12px;text-decoration:none">Descargar APK (Android)</a>
      <a href="https://app.rabbitty.me/updates" style="display:block;text-align:center;color:#FF8FB8;font-weight:800;font-size:12px;padding:6px;text-decoration:none">Ver novedades y versiones →</a>
    </div>
    <p style="font-size:11px;color:#94A3B8;margin:18px 0 0">Recibes este correo porque te suscribiste a las novedades de Rabbitty.</p>
  </div>
</div></body></html>`;
        let sent = 0;
        let failed = 0;
        for (const sub of subs.rows) {
          const unsub = `https://app.rabbitty.me/api/updates/unsubscribe?token=${encodeURIComponent(sub.unsubscribeToken)}`;
          const body = html.replace(
            'Recibes este correo porque te suscribiste a las novedades de Rabbitty.',
            `Recibes este correo porque te suscribiste a las novedades de Rabbitty. <a href="${unsub}" style="color:#FF8FB8">Darme de baja</a>.`,
          );
          try {
            const r = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                from: 'Rabbitty <hola@rabbitty.me>',
                to: [sub.email],
                subject: `Rabbitty ${version} ya está disponible`,
                html: body,
              }),
            });
            if (r.ok) sent++;
            else failed++;
          } catch {
            failed++;
          }
          await new Promise((r) => setTimeout(r, 350));
        }
        await client.query(
          `UPDATE "release_subscribers" SET "lastNotifiedAt"=now() WHERE "status"='CONFIRMED'`,
        );
        console.log(`▸ Suscriptores: ${sent} correos enviados · ${failed} fallidos`);
      } else if (subs.rows.length === 0) {
        console.log('▸ Suscriptores: 0 confirmados (no se envió correo de lista)');
      }
    } catch (subErr) {
      console.warn('▸ Suscriptores: no se pudieron enviar los correos:', subErr.message);
    }

    // Drena el worker ya mismo (si tenemos CRON_SECRET). No es fatal si falla.
    const secret = process.env.CRON_SECRET;
    if (secret && q.rowCount > 0) {
      try {
        const worker = await fetch('https://app.rabbitty.me/api/cron/notifications-worker?limit=100', {
          headers: { Authorization: `Bearer ${secret}` },
        });
        console.log(`▸ Worker de notificaciones: HTTP ${worker.status}`);
      } catch (e) {
        console.warn('▸ Worker no respondió (se drenará en el cron):', e.message);
      }
    }
  }
} finally {
  await client.end();
}

console.log(`\n✓ Listo · https://app.rabbitty.me/updates`);
console.log(`  Descarga Android: https://admin.rabbitty.me/api/releases/android/latest`);

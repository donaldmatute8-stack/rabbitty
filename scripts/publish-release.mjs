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

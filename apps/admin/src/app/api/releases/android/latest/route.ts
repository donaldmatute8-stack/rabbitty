import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { AwsClient } from "aws4fetch";
import { getCoreDb } from "@rabbitty/api/db";
import { appReleases } from "@rabbitty/database-core/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * ── Descarga pública del último APK Android ────────────────────────────────
 *
 * El bucket es privado: este proxy lee el objeto con las credenciales del
 * servidor y lo entrega con content-type/nombre correctos. La fila publicada
 * vive en `app_releases`; /updates apunta aquí.
 */
export async function GET() {
  try {
    const db = getCoreDb();
    const [release] = await db
      .select()
      .from(appReleases)
      .where(and(eq(appReleases.platform, "android"), eq(appReleases.status, "PUBLISHED")))
      .orderBy(desc(appReleases.publishedAt))
      .limit(1);

    if (!release?.s3Key) {
      return NextResponse.json({ error: "Todavía no hay APK publicado." }, { status: 404 });
    }

    const endpoint = process.env.BACKUP_S3_ENDPOINT;
    const bucket = process.env.BACKUP_S3_BUCKET;
    const accessKeyId = process.env.BACKUP_S3_ACCESS_KEY_ID;
    const secretAccessKey = process.env.BACKUP_S3_SECRET_ACCESS_KEY;
    const region = process.env.BACKUP_S3_REGION || "auto";
    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
      return NextResponse.json({ error: "S3 no configurado." }, { status: 503 });
    }

    const host = new URL(endpoint).host;
    const objectUrl = `https://${bucket}.${host}/${release.s3Key.split("/").map(encodeURIComponent).join("/")}`;
    const aws = new AwsClient({ accessKeyId, secretAccessKey, region, service: "s3" });
    const res = await aws.fetch(objectUrl, { method: "GET" });

    if (!res.ok || !res.body) {
      return NextResponse.json({ error: `No se pudo leer el APK (${res.status}).` }, { status: 502 });
    }

    const file = `rabbitty-${release.version}${release.build ? `-${release.build}` : ""}.apk`;
    return new Response(res.body, {
      status: 200,
      headers: {
        "content-type": "application/vnd.android.package-archive",
        "content-length": res.headers.get("content-length") || String(release.fileSize || ""),
        "content-disposition": `attachment; filename="${file}"`,
        "cache-control": "public, max-age=300, s-maxage=300",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[RELEASE_APK]", error);
    return NextResponse.json({ error: "No se pudo descargar el APK." }, { status: 500 });
  }
}

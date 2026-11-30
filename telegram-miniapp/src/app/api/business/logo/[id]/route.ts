import { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ownedBusinesses } from "@/db/schema";

/**
 * ── Logo del negocio como imagen cacheable ──────────────────────────────────
 *
 * Antes el feed mandaba el logo dos veces (logo_base64 + logoUrl) como data URI
 * de hasta ~200 KB por negocio. Eso inflaba el JSON del mapa y se descargaba en
 * cada apertura. Aquí se sirve una sola vez como imagen con caché, y el feed
 * solo manda esta ruta.
 *
 * Reglas:
 * - Solo negocios APPROVED y no sandbox (mismo filtro que el feed).
 * - Data URI: se decodifica en servidor (máx. 3 MB).
 * - URL http(s): redirect 307 para no duplicar tráfico.
 * - Nunca se aceptan otros esquemas.
 */

export const dynamic = "force-dynamic";

const MAX_LOGO_BYTES = 3 * 1024 * 1024;
const CACHE = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: { "cache-control": "public, max-age=60" },
  });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!id || id.length > 64) return notFound();

  const [business] = await db
    .select({ logoUrl: ownedBusinesses.logoUrl })
    .from(ownedBusinesses)
    .where(
      and(
        eq(ownedBusinesses.id, id),
        eq(ownedBusinesses.status, "APPROVED"),
        eq(ownedBusinesses.sandbox, false),
      ),
    )
    .limit(1);

  const raw = business?.logoUrl?.trim();
  if (!raw) return notFound();

  if (/^https?:\/\//i.test(raw)) {
    return Response.redirect(raw, 307);
  }

  const match = /^data:(image\/(?:png|jpe?g|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(raw);
  if (!match) return notFound();

  const bytes = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  if (bytes.length === 0 || bytes.length > MAX_LOGO_BYTES) return notFound();

  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": match[1].toLowerCase(),
      "content-length": String(bytes.length),
      "cache-control": CACHE,
    },
  });
}

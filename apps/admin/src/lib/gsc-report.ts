import crypto from "node:crypto";

/**
 * ── Google Search Console (solo lectura) ────────────────────────────────────
 *
 * Sin dependencias externas: firma JWT RS256 con la service account y consulta
 * Search Analytics API. Se activa solo si existen las variables:
 *   GSC_SERVICE_ACCOUNT_JSON_BASE64  (o GSC_SERVICE_ACCOUNT_JSON en una línea)
 *   GSC_SITE_URL                     (opcional; default busca sc-domain:rabbitty.me)
 *
 * La service account debe tener acceso de lectura en la propiedad de GSC.
 */

export type GscTotals = {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

export type GscQueryRow = GscTotals & { query: string };

export type GscWeeklyReport = {
  configured: boolean;
  siteUrl?: string;
  period?: { start: string; end: string; prevStart: string; prevEnd: string };
  current?: GscTotals;
  previous?: GscTotals;
  topQueries?: GscQueryRow[];
  error?: string;
};

type Creds = { client_email: string; private_key: string };

function parseCreds(): Creds | null {
  const b64 = (process.env.GSC_SERVICE_ACCOUNT_JSON_BASE64 || "").trim();
  const plain =
    (process.env.GSC_SERVICE_ACCOUNT_JSON || "").trim() ||
    (process.env.GOOGLE_SEARCH_CONSOLE_CREDENTIALS || "").trim();
  let raw = "";
  if (b64) {
    try {
      raw = Buffer.from(b64, "base64").toString("utf8");
    } catch {
      return null;
    }
  } else {
    raw = plain;
  }
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as { client_email?: string; private_key?: string };
    if (!j.client_email || !j.private_key) return null;
    return {
      client_email: String(j.client_email),
      private_key: String(j.private_key).replace(/\\n/g, "\n"),
    };
  } catch {
    return null;
  }
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function getAccessToken(creds: Creds): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(
    JSON.stringify({
      iss: creds.client_email,
      scope: "https://www.googleapis.com/auth/webmasters.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsigned)
    .sign(creds.private_key)
    .toString("base64url");
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => null)) as
    | { access_token?: string; error_description?: string }
    | null;
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || `gsc_token_${res.status}`);
  }
  return data.access_token;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function normalizeTotals(row: Record<string, unknown> | undefined): GscTotals {
  return {
    clicks: Number(row?.clicks ?? 0),
    impressions: Number(row?.impressions ?? 0),
    ctr: Number(row?.ctr ?? 0),
    position: Number(row?.position ?? 0),
  };
}

async function resolveSiteUrl(token: string): Promise<string> {
  const configured = (process.env.GSC_SITE_URL || "").trim();
  if (configured) return configured;
  const res = await fetch("https://www.googleapis.com/webmasters/v3/sites", {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => null)) as
    | { siteEntry?: Array<{ siteUrl?: string }> }
    | null;
  const sites = (data?.siteEntry || []).map((s) => String(s.siteUrl || "")).filter(Boolean);
  const match =
    sites.find((s) => s === "sc-domain:rabbitty.me") ||
    sites.find((s) => s.includes("rabbitty.me")) ||
    sites[0];
  if (!match) throw new Error("sin propiedad accesible en Search Console");
  return match;
}

async function queryAnalytics(
  token: string,
  siteUrl: string,
  body: Record<string, unknown>,
): Promise<Array<Record<string, unknown>>> {
  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    },
  );
  const data = (await res.json().catch(() => null)) as
    | { rows?: Array<Record<string, unknown>>; error?: { message?: string } }
    | null;
  if (!res.ok) throw new Error(data?.error?.message || `gsc_query_${res.status}`);
  return data?.rows || [];
}

/** Reporte semanal de GSC (últimos 7 días con lag de 2 días vs 7 previos). */
export async function getGscWeeklyReport(now: Date = new Date()): Promise<GscWeeklyReport> {
  const creds = parseCreds();
  if (!creds) return { configured: false, error: "GSC no configurado" };

  try {
    const token = await getAccessToken(creds);
    const siteUrl = await resolveSiteUrl(token);

    const end = new Date(now.getTime() - 2 * 86_400_000);
    const start = new Date(end.getTime() - 6 * 86_400_000);
    const prevEnd = new Date(start.getTime() - 86_400_000);
    const prevStart = new Date(prevEnd.getTime() - 6 * 86_400_000);
    const period = {
      start: isoDate(start),
      end: isoDate(end),
      prevStart: isoDate(prevStart),
      prevEnd: isoDate(prevEnd),
    };

    const [curRows, prevRows, queryRows] = await Promise.all([
      queryAnalytics(token, siteUrl, { startDate: period.start, endDate: period.end, rowLimit: 1 }),
      queryAnalytics(token, siteUrl, { startDate: period.prevStart, endDate: period.prevEnd, rowLimit: 1 }),
      queryAnalytics(token, siteUrl, {
        startDate: period.start,
        endDate: period.end,
        dimensions: ["query"],
        rowLimit: 5,
      }),
    ]);

    return {
      configured: true,
      siteUrl,
      period,
      current: normalizeTotals(curRows[0]),
      previous: normalizeTotals(prevRows[0]),
      topQueries: queryRows.map((row) => ({
        query: String(row.keys && Array.isArray(row.keys) ? row.keys[0] : ""),
        ...normalizeTotals(row),
      })),
    };
  } catch (err) {
    return {
      configured: true,
      error: err instanceof Error ? err.message.slice(0, 200) : "gsc_error",
    };
  }
}

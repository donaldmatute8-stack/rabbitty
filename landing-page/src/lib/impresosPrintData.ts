import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "./db";
import { detectNicheKey } from "./impresosTemplates";

/**
 * Datos y reglas del kit de imprenta server-side.
 *
 * La UI de /impresos puede cambiar bono/plantilla; el PDF siempre vuelve a leer
 * el negocio y sus planes de la base para no imprimir datos viejos. La estética
 * se resuelve en `impresosPrintPdf.tsx`.
 */

export type PrintBenefitRule = {
  type: string;
  quotaPerCycle: number;
  cycleResetType: string;
  discountPct?: number;
  creditBalance?: number;
};

export type PrintPlan = {
  planId: string;
  name: string;
  description: string | null;
  badgeColor: string | null;
  priceFiat: number;
  currency: string;
  billingInterval: string;
  benefitRules: PrintBenefitRule[];
};

export type PrintBusiness = {
  id: string;
  name: string;
  category: string;
  address: string;
  rewardPercentage: number;
  refCode: string;
  logoUrl: string | null;
  welcomeBunz: number;
  welcomeBonusActive: boolean;
  nicheKey: string;
  plans: PrintPlan[];
};

export type PrintAccessResult =
  | { ok: true; scopeBusinessId: string | null; mode: "admin" | "temp" }
  | { ok: false; error: string };

const ADMIN_SECRET =
  process.env.IMPRESOS_ADMIN_SECRET || "rabbitty_admin_authorized_gtm_2026";

function parseGalleryFirst(raw: unknown): string | null {
  if (!raw) return null;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) && parsed.length > 0 ? String(parsed[0]) : null;
  } catch {
    return null;
  }
}

function normalizePlanRules(raw: unknown): PrintBenefitRule[] {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? (parsed as PrintBenefitRule[]) : [];
  } catch {
    return [];
  }
}

export async function validatePrintAccess(
  access: string | null,
  businessId: string,
): Promise<PrintAccessResult> {
  const clean = String(access || "").trim();
  if (clean && clean === ADMIN_SECRET) {
    return { ok: true, scopeBusinessId: null, mode: "admin" };
  }

  if (!/^[A-Z0-9]{8}$/i.test(clean)) {
    return { ok: false, error: "Acceso inválido. Usa la clave admin o un código temporal." };
  }

  const client = sql;
  if (!client) {
    return { ok: false, error: "Base de datos no configurada." };
  }

  try {
    const rows = await client`
      SELECT value FROM "systemSettings" WHERE key = 'impresos_temp_access' LIMIT 1
    `;
    let config: Record<
      string,
      { expiresAt: string; scopeBusinessId?: string | null }
    > = {};
    try {
      if (rows[0]?.value) config = JSON.parse(String(rows[0].value));
    } catch {
      config = {};
    }
    const entry = config[clean.toUpperCase()];
    if (!entry || new Date(entry.expiresAt).getTime() < Date.now()) {
      return { ok: false, error: "El código temporal expiró. Pide uno nuevo." };
    }
    if (entry.scopeBusinessId && entry.scopeBusinessId !== businessId) {
      return {
        ok: false,
        error: "Este código temporal está limitado a otro negocio.",
      };
    }
    return {
      ok: true,
      scopeBusinessId: entry.scopeBusinessId ?? null,
      mode: "temp",
    };
  } catch {
    return { ok: false, error: "No se pudo validar el acceso." };
  }
}

export async function loadPrintBusiness(
  key: string,
): Promise<PrintBusiness | null> {
  const client = sql;
  if (!client) return null;

  let rows: Record<string, unknown>[] = [];
  try {
    rows = (await client`
      SELECT id, name, category, "rewardPercentage", address, "logoUrl", gallery,
             slug, COALESCE(slug, SUBSTRING(id::text, 1, 8)) AS "refCode"
      FROM "ownedBusinesses"
      WHERE id::text = ${key} OR slug = ${key}
      LIMIT 1
    `) as unknown as Record<string, unknown>[];
  } catch {
    rows = [];
  }

  // Compatibilidad con el fallback histórico del selector (`626cafe`).
  if (rows.length === 0 && /626/i.test(key)) {
    try {
      rows = (await client`
        SELECT id, name, category, "rewardPercentage", address, "logoUrl", gallery,
               slug, COALESCE(slug, SUBSTRING(id::text, 1, 8)) AS "refCode"
        FROM "ownedBusinesses"
        WHERE name ILIKE '%626%'
        LIMIT 1
      `) as unknown as Record<string, unknown>[];
    } catch {
      rows = [];
    }
  }

  const row = rows[0];
  if (!row) return null;

  const id = String(row.id);
  let welcomeBunz = 25;
  let welcomeBonusActive = true;
  try {
    const cfg = await client`
      SELECT key, value FROM "systemSettings"
      WHERE key IN ('welcome_bonus_tenant_config', 'welcome_bonus_active')
    `;
    for (const setting of cfg as unknown as { key: string; value: string }[]) {
      if (setting.key === "welcome_bonus_active") {
        welcomeBonusActive = String(setting.value) !== "false";
      }
      if (setting.key === "welcome_bonus_tenant_config") {
        try {
          const config = JSON.parse(String(setting.value)) as Record<string, number>;
          const value = Number(config[id]);
          if (Number.isFinite(value)) welcomeBunz = value;
        } catch {
          /* configuración inválida: default 25 */
        }
      }
    }
  } catch {
    /* sin configuración: default 25 */
  }

  let planRows: Record<string, unknown>[] = [];
  try {
    planRows = (await client`
      SELECT
        mp.id AS "planId",
        mp.name,
        mp.description,
        mp."badgeColor",
        mpv."priceFiat",
        mpv.currency,
        mpv."billingInterval",
        mpv."benefitRules"
      FROM "membership_plans" mp
      INNER JOIN "membership_plan_versions" mpv ON mpv.id = mp."currentVersionId"
      WHERE mp."businessId" = ${id}
        AND mp."isActive" = true
        AND mpv."isPublished" = true
      ORDER BY mpv."priceFiat" ASC
      LIMIT 6
    `) as unknown as Record<string, unknown>[];
  } catch {
    planRows = [];
  }

  const name = String(row.name ?? "Negocio Rabbitty");
  const category = String(row.category ?? "Local Afiliado");

  return {
    id,
    name,
    category,
    address: String(row.address ?? ""),
    rewardPercentage: Number(row.rewardPercentage ?? 25) || 25,
    refCode: String(row.refCode ?? id.slice(0, 8)),
    logoUrl: row.logoUrl
      ? String(row.logoUrl)
      : parseGalleryFirst(row.gallery),
    welcomeBunz: Math.min(200, Math.max(5, Math.round(welcomeBunz || 25))),
    welcomeBonusActive,
    nicheKey: detectNicheKey(`${category} ${name}`),
    plans: planRows.map((plan) => ({
      planId: String(plan.planId),
      name: String(plan.name),
      description: plan.description ? String(plan.description) : null,
      badgeColor: plan.badgeColor ? String(plan.badgeColor) : null,
      priceFiat: Number(plan.priceFiat ?? 0),
      currency: String(plan.currency ?? "MXN"),
      billingInterval: String(plan.billingInterval ?? "MONTHLY"),
      benefitRules: normalizePlanRules(plan.benefitRules),
    })),
  };
}

/** Convierte el logo del negocio en data URI para embeberlo en el PDF. */
export async function resolveImageDataUri(
  src: string | null,
  fallbackPath = "/logo_conejo.png",
): Promise<string | null> {
  const candidates = [src, fallbackPath].filter(Boolean) as string[];
  for (const candidate of candidates) {
    try {
      if (candidate.startsWith("data:")) return candidate;
      if (candidate.startsWith("/")) {
        const file = await readFile(
          path.join(process.cwd(), "public", candidate.replace(/^\/+/, "")),
        );
        return `data:image/png;base64,${file.toString("base64")}`;
      }
      if (candidate.startsWith("http://") || candidate.startsWith("https://")) {
        const response = await fetch(candidate, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) continue;
        const type = response.headers.get("content-type") || "image/png";
        if (!type.startsWith("image/")) continue;
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length > 6 * 1024 * 1024) continue;
        return `data:${type};base64,${buffer.toString("base64")}`;
      }
    } catch {
      /* intenta el siguiente */
    }
  }
  return null;
}

export function printFileSlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/**
 * ── Neon: estado y guardia de configuración ─────────────────────────────────
 *
 * No lee consumo (la API de consumo es Scale+). Sí lee el endpoint y corrige la
 * deriva que nos costó la caída: scale-to-zero en 0 y CU máximo alto.
 *
 * `ensureNeonConfig` es la única acción de "infra" permitida: cambia dos
 * parámetros del compute, nada de datos.
 */

const BASE = "https://console.neon.tech/api/v2";

export type NeonEndpointState = {
  id: string;
  host: string;
  state: string;
  suspendSeconds: number;
  maxCu: number;
  lastActive: string | null;
};

export function neonConfigured(): boolean {
  return Boolean(process.env.NEON_API_KEY && process.env.NEON_PROJECT_ID);
}

function headers() {
  return {
    Authorization: `Bearer ${process.env.NEON_API_KEY}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

let cache: { at: number; value: NeonEndpointState | null } | null = null;
const TTL = 5 * 60_000;

export async function getNeonEndpoint(force = false): Promise<NeonEndpointState | null> {
  if (!neonConfigured()) return null;
  if (!force && cache && Date.now() - cache.at < TTL) return cache.value;

  try {
    const projectId = process.env.NEON_PROJECT_ID;
    const res = await fetch(`${BASE}/projects/${projectId}/endpoints`, {
      headers: headers(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      cache = { at: Date.now(), value: null };
      return null;
    }
    const data = (await res.json()) as { endpoints?: Array<Record<string, unknown>> };
    const ep = (data.endpoints ?? []).find((e) => e.type === "read_write") ?? data.endpoints?.[0];
    if (!ep) {
      cache = { at: Date.now(), value: null };
      return null;
    }
    const value: NeonEndpointState = {
      id: String(ep.id),
      host: String(ep.host),
      state: String(ep.current_state ?? "?"),
      suspendSeconds: Number(ep.suspend_timeout_seconds ?? 0),
      maxCu: Number(ep.autoscaling_limit_max_cu ?? 0),
      lastActive: ep.last_active ? String(ep.last_active) : null,
    };
    cache = { at: Date.now(), value };
    return value;
  } catch {
    cache = { at: Date.now(), value: null };
    return null;
  }
}

/**
 * Corrige scale-to-zero y tope de CU si están mal. Devuelve un resumen de lo
 * aplicado; si ya estaba bien, no llama a la API.
 *
 * El valor exacto de `suspend_timeout_seconds` NO se impone aquí: lo decide
 * `ops-neon-suspend` según la hora y los giros abiertos. Esta guardia solo
 * cubre el caso peligroso (0 = nunca suspende, el que nos costó la caída).
 */
export async function ensureNeonConfig(): Promise<string> {
  if (!neonConfigured()) return "sin NEON_API_KEY/NEON_PROJECT_ID";
  const ep = await getNeonEndpoint(true);
  if (!ep) return "no pude leer el endpoint";
  const patch: Record<string, number> = {};
  if (ep.suspendSeconds < 60) patch.suspend_timeout_seconds = 300;
  if (ep.maxCu > 2) patch.autoscaling_limit_max_cu = 1;
  if (Object.keys(patch).length === 0) return "ya estaba correcto";

  const res = await fetch(`${BASE}/projects/${process.env.NEON_PROJECT_ID}/endpoints/${ep.id}`, {
    method: "PATCH",
    headers: headers(),
    body: JSON.stringify({ endpoint: patch }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return `PATCH HTTP ${res.status}`;
  cache = null;
  return `aplicado ${JSON.stringify(patch)}`;
}

/**
 * Cambia solo el timeout de suspensión del endpoint.
 * Se separa de `ensureNeonConfig` porque tiene otro dueño: la política horaria.
 *
 * Devuelve `planFloor: true` cuando Neon rechaza el valor por el plan
 * ("suspend interval is too short for your plan"): en Launch el mínimo es 300 s,
 * así que no tiene sentido reintentar.
 */
export async function setNeonSuspendSeconds(
  endpointId: string,
  seconds: number,
): Promise<{ ok: boolean; detail: string; planFloor?: boolean }> {
  if (!neonConfigured()) return { ok: false, detail: "sin NEON_API_KEY/NEON_PROJECT_ID" };
  const clamped = Math.min(300, Math.max(60, Math.round(seconds)));
  try {
    const res = await fetch(
      `${BASE}/projects/${process.env.NEON_PROJECT_ID}/endpoints/${endpointId}`,
      {
        method: "PATCH",
        headers: headers(),
        body: JSON.stringify({ endpoint: { suspend_timeout_seconds: clamped } }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (res.ok) {
      cache = null;
      return { ok: true, detail: `${clamped}s` };
    }
    const body = await res.text().catch(() => "");
    return {
      ok: false,
      detail: `HTTP ${res.status} ${body.slice(0, 120)}`,
      planFloor: /too short for your plan/i.test(body),
    };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message.slice(0, 120) : "error de red" };
  }
}

/**
 * ── Acceso al admin móvil de respaldo (`/m`) ────────────────────────────────
 *
 * Regla de apertura (2026-12):
 * - Dueños y gerentes de negocios **aprobados/verificados y no sandbox** entran
 *   automáticamente; no hace falta activar tenant por tenant.
 * - `MOBILE_ADMIN_TENANTS` queda como allowlist de pilotos sandbox (Ka13).
 * - `MOBILE_ADMIN_V1=1` abre a todos (override global).
 * - `MOBILE_ADMIN_KILL_SWITCH=1` apaga `/m` sin desplegar.
 *
 * La decisión vive en el servidor; ni el layout ni el router confían en ids
 * enviados por el cliente. `packages/api` es la fuente única para que el gate
 * del layout y el de `mobileAdmin.capabilities` no puedan divergir.
 */

const ALLOWLIST_ENV = "MOBILE_ADMIN_TENANTS";
const KILL_SWITCH_ENV = "MOBILE_ADMIN_KILL_SWITCH";

/** Estados con acceso móvil abierto. */
const OPEN_STATUSES = new Set(["APPROVED", "VERIFIED", "ACTIVE"]);

export type MobileAdminBusiness = {
  id: string;
  status?: string | null;
  sandbox?: boolean | null;
};

export function mobileAdminTenantAllowlist(): string[] {
  return (process.env[ALLOWLIST_ENV] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

export function isMobileAdminGloballyEnabled(): boolean {
  return process.env.MOBILE_ADMIN_V1 === "1";
}

/** ¿Está encendida la superficie móvil? (el negocio se valida en el router). */
export function isMobileAdminEnabled(): boolean {
  return process.env[KILL_SWITCH_ENV] !== "1";
}

/**
 * ¿Este negocio puede entrar al admin móvil?
 *
 * Acepta un id (compatibilidad) o el negocio completo. El sandbox nunca entra
 * por la regla abierta: solo por allowlist, para que un negocio de prueba no
 * aparezca como producción.
 */
export function isMobileAdminTenantAllowed(business: string | MobileAdminBusiness): boolean {
  if (isMobileAdminGloballyEnabled()) return true;
  const allowlist = mobileAdminTenantAllowlist();
  if (typeof business === "string") return allowlist.includes(business);
  if (allowlist.includes(business.id)) return true;
  if (business.sandbox) return false;
  const status = String(business.status ?? "").toUpperCase();
  return OPEN_STATUSES.has(status);
}

/**
 * ── Acceso al admin móvil de respaldo (`/m`) ────────────────────────────────
 *
 * El piloto no se abre a todos los tenants con un flag global: se habilita por
 * allowlist (`MOBILE_ADMIN_TENANTS`, ids de `ownedBusinesses` separados por
 * coma). `MOBILE_ADMIN_V1=1` sigue existiendo, pero solo para un rollout
 * completo deliberado.
 *
 * La decisión vive en el servidor; ni el layout ni el router confían en ids
 * enviados por el cliente. `packages/api` es la fuente única para que el gate
 * del layout y el de `mobileAdmin.capabilities` no puedan divergir.
 */

const ALLOWLIST_ENV = "MOBILE_ADMIN_TENANTS";

export function mobileAdminTenantAllowlist(): string[] {
  return (process.env[ALLOWLIST_ENV] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

export function isMobileAdminGloballyEnabled(): boolean {
  return process.env.MOBILE_ADMIN_V1 === "1";
}

/** ¿Existe al menos un tenant habilitado? (el layout no conoce la sesión). */
export function isMobileAdminEnabled(): boolean {
  return isMobileAdminGloballyEnabled() || mobileAdminTenantAllowlist().length > 0;
}

/** ¿Este negocio puede entrar al admin móvil? */
export function isMobileAdminTenantAllowed(businessId: string | null | undefined): boolean {
  if (isMobileAdminGloballyEnabled()) return true;
  if (!businessId) return false;
  return mobileAdminTenantAllowlist().includes(businessId);
}

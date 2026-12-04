/**
 * ── TLS hacia la base de datos ──────────────────────────────────────────────
 *
 * `sslmode=require` cifra pero NO valida la cadena: un atacante en la red
 * podría interceptar. Este helper permite activar validación real sin cambiar
 * el comportamiento por defecto (rollback por variable de entorno):
 *
 *   DATABASE_SSL_VERIFY=1  → rejectUnauthorized: true
 *   DATABASE_SSL_CA=<PEM>  → CA a validar (si el proveedor usa una propia)
 *   sslmode=verify-full    → activa validación aunque no esté la variable
 *   sslmode=require        → sigue cifrando sin validar (comportamiento actual)
 *
 * Se aplica a `postgres` (porsager) y a `pg`.
 */

export type DbSslOptions = false | { rejectUnauthorized: boolean; ca?: string };

export function dbWantsSsl(url: string | undefined): boolean {
  if (!url) return false;
  if (/[?&]sslmode=(require|verify-ca|verify-full)/i.test(url)) return true;
  return process.env.DATABASE_SSL === "1";
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function dbSslOptions(url: string | undefined): DbSslOptions {
  if (!url || !dbWantsSsl(url)) return false;
  // Neon sirve su certificado con Let's Encrypt (cadena pública): se puede
  // validar sin CA propia. Verificado desde el contenedor de producción el
  // 2026-12-04 (authorized: true). Escape hatch sin redeploy:
  // DATABASE_SSL_VERIFY=0.
  const neonPublicCa = hostOf(url).endsWith(".neon.tech");
  const verify =
    process.env.DATABASE_SSL_VERIFY === "0"
      ? false
      : process.env.DATABASE_SSL_VERIFY === "1" ||
        neonPublicCa ||
        /[?&]sslmode=verify-(ca|full)/i.test(url);
  if (!verify) return { rejectUnauthorized: false };
  const caRaw = process.env.DATABASE_SSL_CA;
  // Las variables de entorno suelen traer "\n" literales en el PEM.
  const ca = typeof caRaw === "string" ? caRaw.replace(/\\n/g, "\n") : undefined;
  return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
}

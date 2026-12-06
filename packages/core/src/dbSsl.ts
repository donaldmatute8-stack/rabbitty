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
  if (process.env.DATABASE_SSL === "1") return true;
  // Mismo criterio que `needsSsl` del miniapp: cualquier host remoto va por
  // TLS. Sin esto, una URL de Neon sin `sslmode` intentaba texto plano.
  return !isLocalHost(hostOf(url));
}

function isLocalHost(host: string): boolean {
  return (
    !host ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  );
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
  // La validación se activa explícitamente (DATABASE_SSL_VERIFY=1 o
  // sslmode=verify-full). No se activa por proveedor: cada entorno puede
  // apuntar a un host distinto y un certificado que no cubra ese nombre deja
  // la base inaccesible. El escape hatch sigue siendo DATABASE_SSL_VERIFY=0.
  void hostOf;
  const verify =
    process.env.DATABASE_SSL_VERIFY === "1" || /[?&]sslmode=verify-(ca|full)/i.test(url);
  if (!verify) return { rejectUnauthorized: false };
  const caRaw = process.env.DATABASE_SSL_CA;
  // Las variables de entorno suelen traer "\n" literales en el PEM.
  const ca = typeof caRaw === "string" ? caRaw.replace(/\\n/g, "\n") : undefined;
  return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized: true };
}

import NextAuth from "next-auth";
import Resend from "next-auth/providers/resend";
import Credentials from "next-auth/providers/credentials";
import crypto, { createHash } from "crypto";
import { getCoreDb } from "@rabbitty/api/db";
import { dbSslOptions } from "@rabbitty/api/services/dbSsl";
import { verificationTokens, users, ownedBusinesses } from "@rabbitty/database-core";
import { isGodAdminIdentity } from "@rabbitty/api/services/god2fa";
import { eq, sql } from "drizzle-orm";

if (process.env.NODE_ENV === "production") {
  if (!process.env.AUTH_URL || process.env.AUTH_URL.includes("localhost")) {
    process.env.AUTH_URL = "https://admin.rabbitty.me";
  }
  if (!process.env.NEXTAUTH_URL || process.env.NEXTAUTH_URL.includes("localhost")) {
    process.env.NEXTAUTH_URL = "https://admin.rabbitty.me";
  }
}

// DB-backed admin user store (for email/magic link authentication)
function stripSslMode(raw?: string): string | undefined {
  if (!raw) return raw;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("sslmode")) return raw;
    url.searchParams.delete("sslmode");
    return url.toString();
  } catch {
    return raw;
  }
}

const NEON_URL = stripSslMode(process.env.CORE_DATABASE_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL);

async function getPool() {
  if (!NEON_URL) {
    throw new Error(
      "[Auth] Database URL not configured: set CORE_DATABASE_URL (or DATABASE_URL / POSTGRES_URL)."
    );
  }
  const { default: pg } = await import("pg");
  const { Pool } = pg;
  return new Pool({
    connectionString: NEON_URL,
    max: 3,
    // Validación opcional por entorno (sslmode=verify-full o DATABASE_SSL_VERIFY=1).
    ssl: dbSslOptions(NEON_URL),
  });
}

/**
 * El proveedor Resend (magic link) solo debe enviar a identidades del panel:
 * God Admin, ADMIN/AFFILIATE o dueños de negocio. Evita magic links a correos
 * externos o de otros tenants.
 */
async function isAllowedAdminEmail(email: string): Promise<boolean> {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return false;
  if (isGodAdminIdentity(clean)) return true;
  try {
    const db = getCoreDb();
    let u: { id: string; role: string | null } | undefined;
    if (clean.endsWith("@phone.rabbitty.me")) {
      const digits = clean.replace(/\D/g, "").slice(-10);
      [u] = await db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(sql`regexp_replace(${users.phoneNumber}, '\D', '', 'g') LIKE ${'%' + digits}`)
        .limit(1);
    } else {
      [u] = await db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(eq(users.email, clean))
        .limit(1);
    }
    if (!u) return false;
    if (u.role === "ADMIN" || u.role === "AFFILIATE") return true;
    const [owner] = await db
      .select({ id: ownedBusinesses.id })
      .from(ownedBusinesses)
      .where(eq(ownedBusinesses.ownerId, u.id))
      .limit(1);
    return Boolean(owner);
  } catch {
    return false;
  }
}

// Ensure admin_auth_users table exists
async function ensureAdminUsersTable() {
  const pool = await getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "adminAuthUsers" (
      "id" text PRIMARY KEY,
      "email" text NOT NULL UNIQUE,
      "emailVerified" timestamptz,
      "name" text,
      "image" text,
      "createdAt" timestamptz DEFAULT now()
    )
  `);
  await pool.end();
}

// Run once at startup — solo con DDL de runtime habilitado.
//
// Con el rol de aplicación (solo DML) esto falla con "permission denied for
// schema public" y ensuciaba el log en cada arranque. La tabla ya existe y la
// gobiernan las migraciones; `DB_RUNTIME_DDL=1` reactiva el bootstrap.
if (process.env.DB_RUNTIME_DDL === "1") {
  ensureAdminUsersTable().catch(e => console.error("[Auth] Failed to ensure adminAuthUsers table:", e));
}

const customAdapter: any = {
  createUser: async (user: any) => {
    const newUser = {
      id: user.id || crypto.randomUUID(),
      email: user.email,
      emailVerified: user.emailVerified ? new Date(user.emailVerified) : null,
      name: user.name ?? null,
      image: user.image ?? null,
    };
    try {
      const pool = await getPool();
      await pool.query(
        `INSERT INTO "adminAuthUsers" ("id", "email", "emailVerified", "name", "image")
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT ("email") DO UPDATE SET "emailVerified" = EXCLUDED."emailVerified"`,
        [newUser.id, newUser.email, newUser.emailVerified, newUser.name, newUser.image]
      );
      const result = await pool.query(`SELECT * FROM "adminAuthUsers" WHERE "email" = $1`, [newUser.email]);
      await pool.end();
      return result.rows[0] ?? newUser;
    } catch (e) {
      console.error("[Auth DB] createUser error:", e);
      return newUser;
    }
  },
  getUser: async (id: string) => {
    try {
      const pool = await getPool();
      const result = await pool.query(`SELECT * FROM "adminAuthUsers" WHERE "id" = $1`, [id]);
      await pool.end();
      return result.rows[0] ?? null;
    } catch {
      return null;
    }
  },
  getUserByEmail: async (email: string) => {
    try {
      const pool = await getPool();
      const result = await pool.query(`SELECT * FROM "adminAuthUsers" WHERE "email" = $1`, [email]);
      await pool.end();
      return result.rows[0] ?? null;
    } catch {
      return null;
    }
  },
  getUserByAccount: async () => null,
  updateUser: async (user: any) => {
    try {
      const pool = await getPool();
      await pool.query(
        `UPDATE "adminAuthUsers" SET "emailVerified" = $1, "name" = $2 WHERE "id" = $3`,
        [user.emailVerified ?? null, user.name ?? null, user.id]
      );
      const result = await pool.query(`SELECT * FROM "adminAuthUsers" WHERE "id" = $1`, [user.id]);
      await pool.end();
      return result.rows[0] ?? user;
    } catch {
      return user;
    }
  },
  // Required by NextAuth when using Email provider — must exist even if empty
  linkAccount: async () => null,
  createVerificationToken: async (verificationToken: any) => {
    try {
      const db = getCoreDb();
      await db.insert(verificationTokens).values({
        identifier: verificationToken.identifier,
        token: verificationToken.token,
        expires: new Date(verificationToken.expires),
      }).onConflictDoNothing();
    } catch (e) {
      console.error("[Auth DB Error] Error saving verification token:", e);
    }
    return verificationToken;
  },
  useVerificationToken: async ({ identifier, token }: any) => {
    try {
      const db = getCoreDb();
      const [stored] = await db
        .select()
        .from(verificationTokens)
        .where(eq(verificationTokens.token, token));
      if (stored) {
        await db.delete(verificationTokens).where(eq(verificationTokens.token, token));
        return { identifier: stored.identifier, token: stored.token, expires: stored.expires };
      }
    } catch (e) {
      console.error("[Auth DB Error] Error using verification token:", e);
    }
    return null;
  },
};

  // ── Fail-fast SOLO en runtime: durante el build (sin envs) usamos un secreto
  //    efímero que jamás sirve tráfico; en runtime de producción sin AUTH_SECRET
  //    el panel se niega a arrancar antes que firmar sesiones con llave pública. ──
  function resolveAuthSecret(): string {
    const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
    if (secret && secret.length >= 32) return secret;
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return crypto.randomBytes(32).toString("hex");
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "[Auth] AUTH_SECRET no configurado (mínimo 32 caracteres). El panel de administración se niega a firmar sesiones con un secreto hardcodeado."
      );
    }
    return "rabbitty-dev-secret-do-not-use-in-production-0123456789";
  }

const authResult = NextAuth({
  adapter: customAdapter,
  session: { strategy: "jwt" },
  trustHost: true,
  secret: resolveAuthSecret(),
  providers: [
    Resend({
      from: process.env.AUTH_RESEND_FROM || "Rabbitty Team <hola@rabbitty.me>",
      apiKey: process.env.RESEND_API_KEY || process.env.AUTH_RESEND_KEY || process.env.RESEND_KEY,
      async sendVerificationRequest({ identifier: email, url }) {
        const apiKey = process.env.RESEND_API_KEY || process.env.AUTH_RESEND_KEY || process.env.RESEND_KEY;
        if (!apiKey) {
          console.error("[Auth Resend] API Key no encontrada");
          return;
        }
        if (!(await isAllowedAdminEmail(email))) {
          console.warn("[Auth Resend] Magic link bloqueado para identidad no autorizada:", email);
          return;
        }

        const targetOrigin = "https://admin.rabbitty.me";

        // We build our OWN token and confirm page URL so we bypass NextAuth's CSRF cookie
        // requirement AND its internal token hashing. We delete the token NextAuth just
        // inserted, and insert our own raw UUID token.
        const myToken = crypto.randomUUID();
        try {
          const db = getCoreDb();
          await db.delete(verificationTokens).where(eq(verificationTokens.identifier, email));
          await db.insert(verificationTokens).values({
            identifier: email,
            token: myToken,
            expires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
          });
        } catch (e) {
          console.error("[Auth Resend] Error replacing token in DB:", e);
        }

        // /magic-confirm verifies token server-side without CSRF cookies
        const finalUrl = `${targetOrigin}/magic-confirm?token=${encodeURIComponent(myToken)}&email=${encodeURIComponent(email)}`;

        const html = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Acceso Mágico - Rabbitty Admin</title>
</head>
<body style="margin: 0; padding: 0; background-color: #050508; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #ffffff;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #050508; padding: 40px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" max-width="560" border="0" cellspacing="0" cellpadding="0" style="max-width: 560px; background-color: #0e0e14; border: 1px solid rgba(255,255,255,0.1); border-radius: 24px; padding: 40px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.5);">
          <!-- Header Logo -->
          <tr>
            <td align="center" style="padding-bottom: 24px;">
              <table role="presentation" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center" style="background: linear-gradient(135deg, #ec4899 0%, #a855f7 100%); border-radius: 16px; padding: 12px 20px;">
                    <span style="font-size: 20px; font-weight: 900; color: #ffffff; letter-spacing: 2px;">RABBITTY ADMIN</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Title -->
          <tr>
            <td align="center" style="padding-bottom: 16px;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 900; color: #ffffff; letter-spacing: -0.5px;">Acceso Mágico a tu Panel</h1>
            </td>
          </tr>

          <!-- Description -->
          <tr>
            <td align="center" style="padding-bottom: 32px;">
              <p style="margin: 0; font-size: 15px; line-height: 1.6; color: #a1a1aa;">
                Has solicitado un enlace directo para ingresar a tu panel de administración con la cuenta <strong style="color: #ffffff;">${email}</strong>.
              </p>
            </td>
          </tr>

          <!-- Button CTA -->
          <tr>
            <td align="center" style="padding-bottom: 32px;">
              <a href="${finalUrl}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%); color: #ffffff; font-size: 15px; font-weight: 800; text-decoration: none; padding: 16px 36px; border-radius: 14px; box-shadow: 0 8px 25px rgba(236,72,153,0.35);">
                🚀 Ingresar a mi Panel de Administración
              </a>
            </td>
          </tr>

          <!-- Security note -->
          <tr>
            <td align="center" style="border-t: 1px solid rgba(255,255,255,0.08); padding-top: 24px;">
              <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #71717a;">
                Si no solicitaste este correo, puedes ignorarlo de manera segura. El enlace expirará automáticamente.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
        `;

        try {
          const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: process.env.AUTH_RESEND_FROM || "Rabbitty Team <hola@rabbitty.me>",
              to: email,
              subject: "🔑 Acceso Mágico a tu Panel - Rabbitty Admin",
              html,
            }),
          });
          const data = await res.json();
          console.log("[Auth Resend] Email enviado:", data);
        } catch (err) {
          console.error("[Auth Resend Error]:", err);
        }
      },
    }),
    ...(process.env.E2E_TEST === "true" && process.env.NODE_ENV !== "production" ? [
      Credentials({
        id: "test-e2e",
        name: "E2E Test",
        credentials: {
          password: { label: "Password", type: "password" },
        },
        async authorize(credentials) {
          if (credentials?.password === "test") {
            return { id: "e2e-test-user", name: "E2E Tester", email: "e2e@test.me" };
          }
          return null;
        },
      }),
    ] : []),
    Credentials({
      id: "telegram",
      name: "Telegram",
      credentials: {
        id: { label: "Telegram ID", type: "text" },
        username: { label: "Username", type: "text" },
        firstName: { label: "First Name", type: "text" },
        lastName: { label: "Last Name", type: "text" },
        photoUrl: { label: "Photo URL", type: "text" },
        authDate: { label: "Auth Date", type: "text" },
        hash: { label: "Hash", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.id || !credentials?.hash) return null;

        const botToken = process.env.AUTH_TELEGRAM_BOT_TOKEN;
        if (!botToken) return null;

        const dataCheckString = [
          `auth_date=${credentials.authDate ?? ""}`,
          `first_name=${credentials.firstName ?? ""}`,
          `id=${credentials.id}`,
          ...(credentials.lastName ? [`last_name=${credentials.lastName}`] : []),
          ...(credentials.photoUrl ? [`photo_url=${credentials.photoUrl}`] : []),
          `username=${credentials.username ?? ""}`,
        ].join("\n");

        const secretKey = crypto.createHash("sha256").update(botToken).digest();
        const computedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

        if (computedHash !== credentials.hash) return null;

        const authDate = parseInt(credentials.authDate as string, 10);
        if (Number.isNaN(authDate) || Date.now() / 1000 - authDate > 86400) return null;

        return {
          id: credentials.id as string,
          name: [credentials.firstName, credentials.lastName].filter(Boolean).join(" "),
          email: `${credentials.id}@telegram.rabbitty`,
          image: (credentials.photoUrl as string) ?? undefined,
        };
      },
    }),
    Credentials({
      id: "email-token",
      name: "Email Token",
      credentials: {
        token: { label: "Token", type: "text" },
        email: { label: "Email", type: "email" },
      },
      async authorize(credentials) {
        if (!credentials?.token || !credentials?.email) return null;

        try {
          const db = getCoreDb();

          // 1. Find the token in DB
          const [stored] = await db
            .select()
            .from(verificationTokens)
            .where(eq(verificationTokens.token, credentials.token as string));

          if (!stored) {
            console.warn("[email-token] Token no encontrado:", credentials.email);
            return null;
          }

          // 2. Check expiry
          if (new Date(stored.expires) < new Date()) {
            await db.delete(verificationTokens).where(eq(verificationTokens.token, credentials.token as string));
            console.warn("[email-token] Token expirado:", credentials.email);
            return null;
          }

          // 3. Verify email or identifier matches
          const credClean = (credentials.email as string).trim().toLowerCase();
          const storedClean = stored.identifier.trim().toLowerCase();
          let isMatch = storedClean === credClean;
          
          let resolvedEmail = stored.identifier;

          if (!isMatch) {
            const credDigits = credClean.replace(/\D/g, "");
            const storedDigits = storedClean.replace(/\D/g, "");

            // Comparación de dígitos telefónicos si ambos son números
            if (
              credDigits.length >= 8 &&
              storedDigits.length >= 8 &&
              (credDigits.endsWith(storedDigits.slice(-10)) || storedDigits.endsWith(credDigits.slice(-10)))
            ) {
              isMatch = true;
            } else if (credDigits.length >= 8) {
              // El usuario envió un teléfono pero el token se guardó con su correo (o viceversa)
              const [userByPhone] = await db
                .select({ id: users.id, email: users.email })
                .from(users)
                .where(sql`regexp_replace(${users.phoneNumber}, '\\D', '', 'g') LIKE ${'%' + credDigits.slice(-10)}`)
                .limit(1);

              if (userByPhone && userByPhone.email?.toLowerCase() === storedClean) {
                isMatch = true;
                resolvedEmail = userByPhone.email;
              }
            } else if (storedDigits.length >= 8) {
              // El token se guardó con teléfono y el usuario envió correo
              const [userByEmail] = await db
                .select({ id: users.id, phoneNumber: users.phoneNumber })
                .from(users)
                .where(eq(users.email, credClean))
                .limit(1);

              if (userByEmail && userByEmail.phoneNumber) {
                const userPhoneDigits = userByEmail.phoneNumber.replace(/\D/g, "");
                if (userPhoneDigits.endsWith(storedDigits.slice(-10))) {
                  isMatch = true;
                  resolvedEmail = credClean;
                }
              }
            }

            if (!isMatch) {
              console.warn("[email-token] Email mismatch", stored.identifier, credentials.email);
              return null;
            }
          }

          // 4. Consume token (single-use)
          await db.delete(verificationTokens).where(eq(verificationTokens.token, credentials.token as string));

          // If identifier has @, use it for adminAuthUsers; otherwise find email from users table
          if (!resolvedEmail.includes("@")) {
            const digits = resolvedEmail.replace(/\D/g, "");
            const [u] = await db
              .select({ email: users.email })
              .from(users)
              .where(sql`regexp_replace(${users.phoneNumber}, '\\D', '', 'g') LIKE ${'%' + digits.slice(-10)}`)
              .limit(1);
            if (u && u.email) {
              resolvedEmail = u.email;
            } else {
              resolvedEmail = `${digits}@phone.rabbitty.me`;
            }
          }

          if (!(await isAllowedAdminEmail(resolvedEmail))) {
            console.warn("[email-token] Identidad no autorizada:", resolvedEmail);
            return null;
          }

          // 5. Upsert user and return
          const pool = await getPool();
          await pool.query(
            `INSERT INTO "adminAuthUsers" ("id", "email", "emailVerified")
             VALUES (gen_random_uuid()::text, $1, NOW())
             ON CONFLICT ("email") DO UPDATE SET "emailVerified" = NOW()`,
            [resolvedEmail]
          );
          const res = await pool.query(
            `SELECT "id", "email" FROM "adminAuthUsers" WHERE "email" = $1`,
            [resolvedEmail]
          );
          await pool.end();

          const user = res.rows[0];
          if (!user) return null;

          console.log("[email-token] ✅ Sesión creada para:", user.email);
          return { id: user.id, email: user.email, name: user.email };
        } catch (err) {
          console.error("[email-token] Error:", err);
          return null;
        }
      },
    }),
    Credentials({
      id: "passkey",
      name: "Passkey",
      credentials: {
        token: { label: "Token", type: "text" },
        email: { label: "Email", type: "email" },
      },
      async authorize(credentials) {
        if (!credentials?.token || !credentials?.email) return null;
        try {
          const db = getCoreDb();
          const identifier = `pk_login:${(credentials.email as string).trim().toLowerCase()}`;
          // Single-use atómico: buscar y borrar el token en un solo paso
          const [row] = await db
            .select()
            .from(verificationTokens)
            .where(eq(verificationTokens.token, credentials.token as string))
            .limit(1);
          if (!row || row.identifier !== identifier) return null;
          if (new Date(row.expires) < new Date()) return null;
          await db.delete(verificationTokens).where(eq(verificationTokens.token, credentials.token as string));

          // Upsert adminAuthUsers (misma ruta que el email-token provider)
          const pool = await getPool();
          await pool.query(
            `INSERT INTO "adminAuthUsers" ("id", "email", "emailVerified")
             VALUES (gen_random_uuid()::text, $1, NOW())
             ON CONFLICT ("email") DO UPDATE SET "emailVerified" = NOW()`,
            [(credentials.email as string).trim().toLowerCase()]
          );
          const res = await pool.query(`SELECT "id", "email" FROM "adminAuthUsers" WHERE "email" = $1`, [(credentials.email as string).trim().toLowerCase()]);
          await pool.end();
          const user = res.rows[0];
          if (!user) return null;
          console.log("[passkey] ✅ Login con passkey:", user.email);
          return { id: user.id, email: user.email, name: user.email };
        } catch (err) {
          console.error("[passkey] authorize error:", err);
          return null;
        }
      },
    }),
    Credentials({
      id: "magic-link",
      name: "Magic Link",
      credentials: {
        token: { label: "Token", type: "text" },
        sid: { label: "Session ID", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.token || !credentials?.sid) return null;

        const coreDbUrl = stripSslMode(process.env.CORE_DATABASE_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL);
        if (!coreDbUrl) {
          console.error("[magic-link] CORE_DATABASE_URL or DATABASE_URL is not set.");
          return null;
        }

        try {
          const { default: pg } = await import("pg");
          const { Pool } = pg;
          const pool = new Pool({
            connectionString: coreDbUrl,
            ssl: coreDbUrl.includes("neon.tech") || process.env.NODE_ENV === "production"
              ? { rejectUnauthorized: false }
              : false,
          });
          const jwtToken = createHash("sha256").update(credentials.token as string).digest("hex");

          const result = await pool.query(
            `SELECT ws."userId", ws."audience", u."id", u."email", u."phoneNumber", u."role",
                    u."firstName", u."lastName", u."username", u."telegramId"
             FROM "webSessions" ws
             JOIN "users" u ON u."id" = ws."userId"
             WHERE ws."id" = $1 AND ws."jwtToken" = $2 AND ws."expiresAt" > NOW()
             LIMIT 1`,
            [credentials.sid, jwtToken]
          );

          if (result.rows.length === 0) {
            await pool.end();
            console.warn('[Magic Link Auth] Session not found or expired:', { sid: credentials.sid });
            return null;
          }

          const user = result.rows[0];
          // Una sesión generada por impresos/business no puede autenticar el admin.
          if (user.audience && user.audience !== "admin") {
            await pool.end();
            console.warn("[Magic Link Auth] Audiencia no admin:", user.audience);
            return null;
          }
          const phoneDigits = String(user.phoneNumber || "").replace(/\D/g, "").slice(-10);
          const identityEmail =
            (user.email || "").trim().toLowerCase() ||
            (phoneDigits ? `${phoneDigits}@phone.rabbitty.me` : `${user.id}@telegram.rabbitty`);

          // Autoridad del lado servidor: el QR no puede iniciar sesión de admin
          // para cualquier Rabbiter. Solo God, rol ADMIN/AFFILIATE o dueño real.
          const owner = await pool.query(
            `SELECT 1 FROM "ownedBusinesses" WHERE "ownerId" = $1 LIMIT 1`,
            [user.id]
          );
          const allowed =
            isGodAdminIdentity(identityEmail) ||
            user.role === "ADMIN" ||
            user.role === "AFFILIATE" ||
            (owner.rowCount ?? 0) > 0;

          if (!allowed) {
            await pool.end();
            console.warn("[Magic Link Auth] Identidad sin acceso al admin:", identityEmail);
            return null;
          }

          // Mantener la fila de identidad del admin (best-effort).
          await pool
            .query(
              `INSERT INTO "adminAuthUsers" ("id", "email", "emailVerified")
               VALUES (gen_random_uuid()::text, $1, NOW())
               ON CONFLICT ("email") DO UPDATE SET "emailVerified" = NOW()`,
              [identityEmail]
            )
            .catch(() => undefined);

          await pool.end();

          return {
            id: user.id,
            name: [user.firstName, user.lastName].filter(Boolean).join(" ") || identityEmail,
            email: identityEmail,
          };
        } catch (err) {
          console.error('[Magic Link Auth Error]:', err);
          return null;
        }
      },
    }),
  ],
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    async session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
    async jwt({ token }) {
      return token;
    },
  },
}) as any;

export const auth = authResult.auth;
export const handlers = authResult.handlers;
export const signIn = authResult.signIn;
export const signOut = authResult.signOut;

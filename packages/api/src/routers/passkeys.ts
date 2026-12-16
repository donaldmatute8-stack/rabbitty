import { z } from "zod";
import crypto from "crypto";
import { and, eq, inArray } from "drizzle-orm";
import { verify as verifyTotp } from "otplib";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server";
import { router, protectedProcedure, publicLimitedProcedure, posProcedure } from "../trpc";
import { auditEntries, passkeys, systemSettings, users, verificationTokens, ownedBusinesses } from "@rabbitty/database-core";
import { branches, restaurants, staff as staffTable } from "@rabbitty/database-restaurant/schema";
import { TRPCError } from "@trpc/server";
import { decryptText } from "../services/crypto";
import { isGodAdminIdentity } from "../services/god2fa";

async function requireTotpIfEnabled(coreDb: any, userId: string, code?: string) {
  const [user] = await coreDb.select({ totpEnabled: users.totpEnabled, totpSecret: users.totpSecret }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user?.totpEnabled) return;
  if (!code || code.length !== 6) throw new TRPCError({ code: "BAD_REQUEST", message: "Se requiere un código de verificación 2FA" });
  const secret = decryptText(user.totpSecret ?? "");
  const result = await verifyTotp({ token: code, secret });
  if (!result.valid) throw new TRPCError({ code: "BAD_REQUEST", message: "Código de verificación inválido" });
}

const rpName = process.env.RP_NAME ?? "Rabbitty Admin";
const rpID = process.env.RP_ID ?? "localhost";
const origin = process.env.ORIGIN ?? `http://${rpID}:3003`;

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/**
 * Retos persistidos (no en memoria) para que sobrevivan reinicios y varias
 * instancias. Se consumen con DELETE ... RETURNING: un reto es de un solo uso.
 */
async function saveChallenge(coreDb: any, identifier: string, challenge: string) {
  await coreDb.delete(verificationTokens).where(eq(verificationTokens.identifier, identifier));
  await coreDb.insert(verificationTokens).values({
    identifier,
    token: challenge,
    expires: new Date(Date.now() + CHALLENGE_TTL_MS),
  });
}

async function takeChallenge(coreDb: any, identifier: string): Promise<string | null> {
  const [row] = await coreDb
    .delete(verificationTokens)
    .where(eq(verificationTokens.identifier, identifier))
    .returning();
  if (!row) return null;
  if (new Date(row.expires).getTime() < Date.now()) return null;
  return row.token as string;
}



/**
 * Identidades que pueden autorizar la salida al panel desde el POS:
 * el dueño del negocio y los ADMIN/MANAGER de la sucursal. Así una passkey
 * registrada por un admin/staff (Touch ID en Mac, Face ID en iPhone) sirve,
 * no solo la del dueño.
 */
async function resolvePosIdentities(ctx: any): Promise<{ businessId: string; userIds: string[] } | null> {
  if (!ctx.branchId) return null;
  const [branch] = await ctx.restaurantDb
    .select({ restaurantId: branches.restaurantId })
    .from(branches)
    .where(eq(branches.id, ctx.branchId))
    .limit(1);
  if (!branch?.restaurantId) return null;
  const [rest] = await ctx.restaurantDb
    .select({ businessId: restaurants.businessId })
    .from(restaurants)
    .where(eq(restaurants.id, branch.restaurantId))
    .limit(1);
  if (!rest?.businessId) return null;
  const [biz] = await ctx.coreDb
    .select({ ownerId: ownedBusinesses.ownerId })
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, rest.businessId))
    .limit(1);

  const staffRows = await ctx.restaurantDb
    .select({ userId: staffTable.userId, role: staffTable.role })
    .from(staffTable)
    .where(and(eq(staffTable.branchId, ctx.branchId), eq(staffTable.isActive, true)));

  const adminIds = staffRows
    .filter((r: { role: string | null; userId: string | null }) =>
      r.userId && ["ADMIN", "MANAGER", "admin", "manager"].includes(String(r.role)))
    .map((r: { userId: string }) => r.userId);

  const userIds = Array.from(new Set([biz?.ownerId, ...adminIds].filter(Boolean))) as string[];
  return { businessId: rest.businessId, userIds };
}

export const passkeysRouter = router({
  generateRegistrationOptions: protectedProcedure.mutation(async ({ ctx }) => {
    const existing = await ctx.coreDb.select({ credentialId: passkeys.credentialId }).from(passkeys).where(eq(passkeys.userId, ctx.userId));
    const excludeCredentials = existing.map((pk) => ({
      id: pk.credentialId,
      transports: [] as AuthenticatorTransportFuture[],
    }));

    const [user] = await ctx.coreDb.select({ email: users.email, firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, ctx.userId)).limit(1);
    const userName = user?.email ?? ctx.userId;
    const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || userName;

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userName,
      userDisplayName: displayName,
      attestationType: "none",
      excludeCredentials,
      authenticatorSelection: { userVerification: "preferred", residentKey: "preferred" },
    });

    await saveChallenge(ctx.coreDb, `pk_reg:${ctx.userId}`, options.challenge);
    return options;
  }),

  verifyRegistration: protectedProcedure
    .input(z.object({
      credential: z.any(),
      deviceName: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const challenge = await takeChallenge(ctx.coreDb, `pk_reg:${ctx.userId}`);
      if (!challenge) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "No registration challenge found. Generate one first." });

      const verification = await verifyRegistrationResponse({
        response: input.credential,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
      });

      if (!verification.verified || !verification.registrationInfo) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Verification failed" });
      }

      const { credential } = verification.registrationInfo;

      await ctx.coreDb.insert(passkeys).values({
        userId: ctx.userId,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString("base64url"),
        counter: credential.counter,
        transports: JSON.stringify(credential.transports ?? []),
        deviceName: input.deviceName ?? "Passkey",
      });

      await ctx.coreDb.insert(auditEntries).values({
        userId: ctx.userId,
        action: "PASSKEY_CREATED",
        resource: "passkeys",
        resourceId: credential.id,
        details: JSON.stringify({
          deviceName: input.deviceName ?? "Passkey",
          transports: credential.transports ?? [],
        }),
      });

      return { success: true };
    }),

  generateAuthenticationOptions: publicLimitedProcedure.query(async ({ ctx }) => {
    if (!ctx.userId) {
      const options = await generateAuthenticationOptions({ rpID, allowCredentials: [] });
      return { ...options, allowCredentials: [] };
    }

    const existing = await ctx.coreDb.select({ credentialId: passkeys.credentialId, transports: passkeys.transports }).from(passkeys).where(eq(passkeys.userId, ctx.userId));
    const allowCredentials = existing.map((pk) => ({
      id: pk.credentialId,
      transports: JSON.parse(pk.transports) as AuthenticatorTransportFuture[],
    }));

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: allowCredentials.length > 0 ? allowCredentials : undefined,
      userVerification: "preferred",
    });

    await saveChallenge(ctx.coreDb, `pk_auth:${ctx.userId}`, options.challenge);
    return options;
  }),

  verifyAuthentication: protectedProcedure
    .input(z.object({ credential: z.any() }))
    .mutation(async ({ ctx, input }) => {
      const challenge = await takeChallenge(ctx.coreDb, `pk_auth:${ctx.userId}`);
      if (!challenge) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "No authentication challenge found" });

      // Localizar la credencial exacta que firmó, no la primera del usuario.
      const response = input.credential as { id?: string; rawId?: string };
      const credentialId = response?.id || response?.rawId;
      if (!credentialId) throw new TRPCError({ code: "BAD_REQUEST", message: "Credencial inválida" });

      const [cred] = await ctx.coreDb
        .select()
        .from(passkeys)
        .where(and(eq(passkeys.userId, ctx.userId), eq(passkeys.credentialId, credentialId)))
        .limit(1);
      if (!cred) throw new TRPCError({ code: "NOT_FOUND", message: "No passkey found for this user" });

      const verification = await verifyAuthenticationResponse({
        response: input.credential,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: cred.credentialId,
          publicKey: Buffer.from(cred.publicKey, "base64url"),
          counter: cred.counter,
          transports: JSON.parse(cred.transports) as AuthenticatorTransportFuture[],
        },
      });

      if (!verification.verified) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Passkey verification failed" });
      }

      await ctx.coreDb.update(passkeys).set({ counter: verification.authenticationInfo.newCounter }).where(eq(passkeys.id, cred.id));

      return { success: true, credentialId: cred.id };
    }),

  // ── LOGIN con passkey (público): options → verify → token single-use para NextAuth ──
  loginOptions: publicLimitedProcedure.mutation(async ({ ctx }) => {
    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: [], // discoverable credentials (Face ID elige la passkey)
      userVerification: "required",
    });
    const loginId = crypto.randomBytes(16).toString("hex");
    await ctx.coreDb.insert(verificationTokens).values({
      identifier: `pk_challenge:${loginId}`,
      token: options.challenge,
      expires: new Date(Date.now() + 3 * 60 * 1000),
    });
    return { options, loginId };
  }),

  loginVerify: publicLimitedProcedure
    .input(z.object({ response: z.any(), loginId: z.string().min(10) }))
    .mutation(async ({ ctx, input }) => {
      const idKey = `pk_challenge:${input.loginId}`;
      const [challengeRow] = await ctx.coreDb
        .select()
        .from(verificationTokens)
        .where(eq(verificationTokens.identifier, idKey))
        .limit(1);
      if (!challengeRow || new Date(challengeRow.expires) < new Date()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Challenge expirado. Intenta de nuevo." });
      }
      const challenge = challengeRow.token;

      // Localizar la credencial por rawId
      let credentialId = "";
      try {
        const resp = input.response as { id?: string; rawId?: string };
        credentialId = resp.id || resp.rawId || "";
      } catch {}
      if (!credentialId) throw new TRPCError({ code: "BAD_REQUEST", message: "Respuesta inválida" });

      const [cred] = await ctx.coreDb.select().from(passkeys).where(eq(passkeys.credentialId, credentialId)).limit(1);
      if (!cred) throw new TRPCError({ code: "NOT_FOUND", message: "Passkey no registrada en este servidor" });

      const verification = await verifyAuthenticationResponse({
        response: input.response,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: cred.credentialId,
          publicKey: Buffer.from(cred.publicKey, "base64url"),
          counter: cred.counter,
          transports: JSON.parse(cred.transports || "[]") as AuthenticatorTransportFuture[],
        },
      });
      if (!verification.verified) throw new TRPCError({ code: "BAD_REQUEST", message: "Verificación fallida" });

      await ctx.coreDb.update(passkeys).set({ counter: verification.authenticationInfo.newCounter }).where(eq(passkeys.id, cred.id));
      // challenge single-use
      await ctx.coreDb.delete(verificationTokens).where(eq(verificationTokens.identifier, idKey));

      const [user] = await ctx.coreDb.select({ email: users.email, firstName: users.firstName }).from(users).where(eq(users.id, cred.userId)).limit(1);
      const email = (user?.email || `passkey-${cred.userId}@rabbitty.me`).toLowerCase();

      // Token single-use (5 min) para el proveedor NextAuth "passkey"
      const loginToken = crypto.randomBytes(32).toString("hex");
      await ctx.coreDb.insert(verificationTokens).values({
        identifier: `pk_login:${email}`,
        token: loginToken,
        expires: new Date(Date.now() + 5 * 60 * 1000),
      });

      return { success: true, token: loginToken, email };
    }),

  // ── Salida del POS con Face ID / huella (passkey del dueño del negocio) ──
  // El terminal no tiene sesión NextAuth: se resuelve el dueño desde la
  // sucursal del token de terminal y se verifica su passkey. Si no hay
  // passkey, el POS cae al PIN (nunca a un bypass).
  exitOptions: posProcedure.query(async ({ ctx }) => {
    const identity = await resolvePosIdentities(ctx);
    if (!identity) return { available: false as const, reason: "NO_BUSINESS" as const };

    const creds = await ctx.coreDb
      .select({ credentialId: passkeys.credentialId, transports: passkeys.transports })
      .from(passkeys)
      .where(inArray(passkeys.userId, identity.userIds));
    if (creds.length === 0) return { available: false as const, reason: "NO_PASSKEY" as const };

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: creds.map((pk) => ({
        id: pk.credentialId,
        transports: JSON.parse(pk.transports || "[]") as AuthenticatorTransportFuture[],
      })),
      userVerification: "required",
    });
    const exitId = crypto.randomBytes(16).toString("hex");
    await saveChallenge(ctx.coreDb, `pk_exit:${exitId}`, options.challenge);
    return { available: true as const, exitId, options };
  }),

  exitVerify: posProcedure
    .input(z.object({ exitId: z.string().min(10), credential: z.any() }))
    .mutation(async ({ ctx, input }) => {
      const identity = await resolvePosIdentities(ctx);
      if (!identity) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Sucursal sin negocio asociado." });

      const challenge = await takeChallenge(ctx.coreDb, `pk_exit:${input.exitId}`);
      if (!challenge) throw new TRPCError({ code: "BAD_REQUEST", message: "Reto expirado. Intenta de nuevo." });

      const response = input.credential as { id?: string; rawId?: string };
      const credentialId = response?.id || response?.rawId;
      if (!credentialId) throw new TRPCError({ code: "BAD_REQUEST", message: "Credencial inválida" });

      const [cred] = await ctx.coreDb
        .select()
        .from(passkeys)
        .where(and(inArray(passkeys.userId, identity.userIds), eq(passkeys.credentialId, credentialId)))
        .limit(1);
      if (!cred) throw new TRPCError({ code: "NOT_FOUND", message: "Esa llave no pertenece a un administrador del negocio." });

      const verification = await verifyAuthenticationResponse({
        response: input.credential,
        expectedChallenge: challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        credential: {
          id: cred.credentialId,
          publicKey: Buffer.from(cred.publicKey, "base64url"),
          counter: cred.counter,
          transports: JSON.parse(cred.transports || "[]") as AuthenticatorTransportFuture[],
        },
      });
      if (!verification.verified) throw new TRPCError({ code: "BAD_REQUEST", message: "Verificación fallida" });

      await ctx.coreDb
        .update(passkeys)
        .set({ counter: verification.authenticationInfo.newCounter })
        .where(eq(passkeys.id, cred.id));

      return { success: true, userId: cred.userId };
    }),

  /**
   * ¿El negocio ya tiene biometría configurada? (para el banner del admin)
   * Mira al dueño y a los ADMIN/MANAGER de la sucursal, no solo al usuario
   * actual: una passkey de Touch ID en la Mac del admin también cuenta.
   */
  businessBiometrics: protectedProcedure.query(async ({ ctx }) => {
    const identity = await resolvePosIdentities(ctx);
    const rows = identity && identity.userIds.length > 0
      ? await ctx.coreDb
          .select({ id: passkeys.id })
          .from(passkeys)
          .where(inArray(passkeys.userId, identity.userIds))
      : [];

    // El God Admin no registra en `passkeys`: sus llaves viven en
    // systemSettings.god_admin_passkeys (el mismo almacén del 2FA del panel).
    // Sin contarlas, el banner del home seguía pidiendo activar biometría
    // después de activarla.
    let godCount = 0;
    if (isGodAdminIdentity(ctx.user?.email ?? "", ctx.user?.name ?? "")) {
      const [row] = await ctx.coreDb
        .select({ value: systemSettings.value })
        .from(systemSettings)
        .where(eq(systemSettings.key, "god_admin_passkeys"))
        .limit(1);
      try {
        const parsed = JSON.parse(row?.value ?? "[]");
        godCount = Array.isArray(parsed) ? parsed.length : 0;
      } catch {
        godCount = 0;
      }
    }

    const business = rows.length;
    return {
      available: business + godCount > 0,
      count: business + godCount,
      business,
      god: godCount,
    };
  }),

  list: protectedProcedure.query(async ({ ctx }) => {
    return await ctx.coreDb.select({
      id: passkeys.id,
      deviceName: passkeys.deviceName,
      createdAt: passkeys.createdAt,
    }).from(passkeys).where(eq(passkeys.userId, ctx.userId)).orderBy(passkeys.createdAt);
  }),

  delete: protectedProcedure
    .input(z.object({ id: z.string().uuid(), verificationCode: z.string().length(6).optional() }))
    .mutation(async ({ ctx, input }) => {
      await requireTotpIfEnabled(ctx.coreDb, ctx.userId, input.verificationCode);
      const [existing] = await ctx.coreDb.select().from(passkeys).where(eq(passkeys.id, input.id)).limit(1);
      if (!existing || existing.userId !== ctx.userId) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      await ctx.coreDb.delete(passkeys).where(eq(passkeys.id, input.id));

      await ctx.coreDb.insert(auditEntries).values({
        userId: ctx.userId,
        action: "PASSKEY_DELETED",
        resource: "passkeys",
        resourceId: input.id,
        details: JSON.stringify({ deviceName: existing.deviceName }),
      });

      return { success: true };
    }),
});

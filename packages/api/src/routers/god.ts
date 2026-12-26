import { settledPaymentStatuses } from "../services/payments/settled";
import { z } from "zod";
import crypto from "crypto";
import { and, eq, sql, desc, gte, inArray, lt, asc } from "drizzle-orm";
import { router, godAdminProcedure } from "../trpc";
import { LEGAL_VERSION } from "../services/legalVersions";
import {
  users,
  ownedBusinesses,
  transactions,
  levels,
  hatTricks,
  achievements,
  presenceSessions,
  systemSettings,
  auditEntries,
  merchantCapacityAccounts,
  merchantCapacityEvents,
  merchantRecoveryProposals,
  merchantRecoveryTerms,
  affiliateReonboardingTokens,
  membershipSubscriptions,
  membershipPlanVersions,
  wishlistGifts,
  wishlistItems,
  referrals,
  notifications,
  notificationDeliveries,
  lifecycleJourneys,
  lifecycleSteps,
  lifecycleRuns,
} from "@rabbitty/database-core";
import { ledgerEntries, rabbitterScoreShadow, platformCommissionHistory } from "@rabbitty/database-restaurant/schema";
import {
  restaurants,
  branches,
  menuCategories,
  menuItems,
  tables as tablesTable,
  orders,
  payments,
  paymentIntents,
  bunzObligations,
  bunzObligationEvents,
  bunzLedgerEntries,
  bunzEconomicLimits,
  bunzRedemptionAttempts,
  bunzControlState,
  bunzReconciliationRuns,
  cashShifts,
} from "@rabbitty/database-restaurant/schema";
// Campañas viven en coreDb
import { affiliateCampaigns, campaignRedemptions } from "@rabbitty/database-core/schema";
import { TRPCError } from "@trpc/server";
import { computeTrustShadow, type TrustPaymentsInput } from "../services/trustRules";
import { computeAllocationShadow } from "../services/allocRules";
import { computeShadowScore } from "../services/ratingRules";
import {
  isValidationPanelEnabled,
  listSnapshots,
  readSnapshot,
  validationDir,
} from "../services/validationSnapshots";
import { settlementCapabilities, settleObligation } from "../services/bunzObligations";
import {
  isEmissionEnabled,
  isPilotMode,
  isRedemptionEnabled,
} from "../services/bunzControls";
import { runReconciliation } from "../services/bunzReconciliation";
import { runValidationCapture } from "../services/validationCapture";
import { getFundBalance, fundCoop, fundMatch, monthPeriod, coopAmount, matchAmount, getCoopPreview, getMatchPreview } from "../services/growthFund";
import { logAudit } from "../middleware/auditLog";

/** Desenrolla result de drizzle raw SQL (rows array en pg driver). */
const sqlRows = (r: unknown) => ((r as { rows?: unknown[] }).rows ?? r) as Array<Record<string, unknown>>;

/** Usuarios con movimientos en un negocio sandbox (solo lectura). */
async function sandboxUserIds(db: any, businessId: string): Promise<string[]> {
  const ref = `biz_${businessId}`;
  const res = await db.execute(sql`
    SELECT DISTINCT regexp_replace("payerSubjectId", '^usr_', '') AS "userId"
    FROM "ledger_entries"
    WHERE "payeeSubjectId" = ${ref} AND "payerSubjectId" LIKE 'usr_%'
    UNION
    SELECT DISTINCT regexp_replace("payeeSubjectId", '^usr_', '') AS "userId"
    FROM "ledger_entries"
    WHERE "payerSubjectId" = ${ref} AND "payeeSubjectId" LIKE 'usr_%'
  `);
  const rows = (res as { rows?: Array<{ userId?: string }> })?.rows ?? (Array.isArray(res) ? res : []);
  return rows.map((r) => String(r.userId || "")).filter(Boolean);
}

/**
 * Ejecuta el fondeo co-op + match del periodo en una sola transacción.
 * Lo comparten el interruptor único (activación) y el botón "Fondear ahora":
 * no hay dos caminos distintos para la misma acción.
 */
async function runCoopMatchFunding(
  ctx: any,
  opts: { pct?: number; matchRequested?: number | null; businessIds?: string[]; force?: boolean } = {},
) {
  const period = monthPeriod();
  const pct = opts.pct ?? 0.1;

  const accounts = await ctx.coreDb
    .select({ businessId: merchantCapacityAccounts.affiliateId })
    .from(merchantCapacityAccounts)
    .where(
      opts.businessIds?.length
        ? inArray(merchantCapacityAccounts.affiliateId, opts.businessIds)
        : eq(merchantCapacityAccounts.status, "ACTIVE"),
    );

  const balanceBefore = await getFundBalance(ctx.restaurantDb);
  const [pending] = await ctx.coreDb
    .select({ amount: sql<number>`coalesce(sum("rewardAmount"), 0)::int` })
    .from(referrals)
    .where(eq(referrals.status, "PENDING"));
  const target = Math.max(Number(pending?.amount ?? 0), 50);

  if (balanceBefore.balance >= target && !opts.force) {
    return {
      skipped: true as const,
      reason: "ALREADY_FUNDED" as const,
      periodStart: period.start,
      balanceBefore: balanceBefore.balance,
      balanceAfter: balanceBefore.balance,
      target,
      coop: [] as any[],
      coopTotal: 0,
      match: null as any,
      matchTotal: 0,
      mintedTotal: 0,
    };
  }

  const results = await ctx.restaurantDb.transaction(async (tx: any) => {
    // Serializa fondeos concurrentes para no sobregirar el fondo.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('sys_growth_fund'))`);

    const coop: Array<{ businessId: string; ok: boolean; amount: number; reason?: string; alreadyDone?: boolean }> = [];
    for (const account of accounts) {
      const res = await fundCoop(tx, {
        businessId: account.businessId,
        pct,
        periodStart: period.start,
        periodEnd: period.end,
      });
      coop.push({
        businessId: res.businessId,
        ok: res.ok,
        amount: res.amount,
        reason: res.reason,
        alreadyDone: res.alreadyDone,
      });
    }

    const match = await fundMatch(tx, {
      program: "madriguera",
      periodStart: period.start,
      requested: opts.matchRequested ?? null,
    });

    return { coop, match };
  });

  const balanceAfter = await getFundBalance(ctx.restaurantDb);
  const coopTotal = results.coop.reduce(
    (acc: number, c: { ok: boolean; amount: number; alreadyDone?: boolean }) =>
      acc + (c.ok && !c.alreadyDone ? c.amount : 0),
    0,
  );
  const matchTotal = results.match && results.match.ok && !results.match.alreadyDone ? results.match.amount : 0;

  return {
    skipped: false as const,
    periodStart: period.start,
    balanceBefore: balanceBefore.balance,
    balanceAfter: balanceAfter.balance,
    target,
    coop: results.coop,
    coopTotal,
    match: results.match,
    matchTotal,
    mintedTotal: coopTotal + matchTotal,
  };
}

/**
 * ── GOD ROUTER: operaciones exclusivas del God Admin (requiere identidad + 2FA) ──
 * Tenants (lista + crear afiliado prueba), Ecosistema, Economía/Ledger,
 * Scaling y Gamificación. Portado 1:1 del AdminPanel móvil a la web.
 */
export const godRouter = router({
  // ── Perfil de la sesión actual para el shell: ¿soy God? ¿2FA? ¿impersonando? ──
  getGodProfile: godAdminProcedure.query(async ({ ctx }) => {
    const [branchRow] = await ctx.restaurantDb
      .select({ name: branches.name, restaurantId: branches.restaurantId })
      .from(branches)
      .where(eq(branches.id, ctx.branchId))
      .limit(1);
    return {
      branchId: ctx.branchId,
      branchName: branchRow?.name ?? null,
      impersonating: ctx.impersonating ?? null,
      twoFaVerified: Boolean(ctx.god2faVerified),
    };
  }),

  // ── Tenants: todos los negocios con owner y sucursal activa (para Entrar como) ──
  listTenants: godAdminProcedure.query(async ({ ctx }) => {
    const bizList = await ctx.coreDb
      .select({
        id: ownedBusinesses.id,
        name: ownedBusinesses.name,
        category: ownedBusinesses.category,
        status: ownedBusinesses.status,
        slug: ownedBusinesses.slug,
        package: ownedBusinesses.package,
        creditLimit: ownedBusinesses.creditLimit,
        creditUsed: ownedBusinesses.creditUsed,
        bunzBalance: ownedBusinesses.bunzBalance,
        participationModel: ownedBusinesses.participationModel,
        createdAt: ownedBusinesses.createdAt,
        ownerName: users.firstName,
        ownerUsername: users.username,
        ownerEmail: users.email,
      })
      .from(ownedBusinesses)
      .leftJoin(users, eq(ownedBusinesses.ownerId, users.id))
      .orderBy(desc(ownedBusinesses.createdAt))
      .limit(100);

    const restaurantRows = await ctx.restaurantDb
      .select({ id: restaurants.id, businessId: restaurants.businessId, name: restaurants.name })
      .from(restaurants);
    const branchRows = await ctx.restaurantDb
      .select({ id: branches.id, restaurantId: branches.restaurantId, name: branches.name, isActive: branches.isActive })
      .from(branches);

    const restByBiz = new Map(restaurantRows.map((r) => [r.businessId, r]));
    const branchByRest = new Map<string, { id: string; name: string; isActive: boolean }[]>();
    for (const b of branchRows) {
      const list = branchByRest.get(b.restaurantId) || [];
      list.push({ id: b.id, name: b.name, isActive: b.isActive });
      branchByRest.set(b.restaurantId, list);
    }

    return bizList.map((b) => {
      const rest = restByBiz.get(b.id);
      const activeBranches = (rest ? branchByRest.get(rest.id) || [] : []).filter((x) => x.isActive);
      return {
        ...b,
        restaurantName: rest?.name ?? null,
        branchId: activeBranches[0]?.id ?? null,
        branchName: activeBranches[0]?.name ?? null,
        branchCount: activeBranches.length,
        canImpersonate: Boolean(activeBranches[0]?.id),
      };
    });
  }),

  /**
   * ── Ciclo de vida: journeys, pasos y runs ────────────────────────────────
   * Vista de solo lectura para el panel God + toggle de pasos.
   */
  lifecycleOverview: godAdminProcedure.query(async ({ ctx }) => {
    const journeys = await ctx.coreDb
      .select()
      .from(lifecycleJourneys)
      .orderBy(asc(lifecycleJourneys.createdAt));
    const steps = journeys.length
      ? await ctx.coreDb
          .select()
          .from(lifecycleSteps)
          .where(inArray(lifecycleSteps.journeyId, journeys.map((j: { id: string }) => j.id)))
          .orderBy(asc(lifecycleSteps.sortOrder))
      : [];
    const runs = await ctx.coreDb
      .select({
        id: lifecycleRuns.id,
        userId: lifecycleRuns.userId,
        status: lifecycleRuns.status,
        channel: lifecycleRuns.channel,
        scheduledAt: lifecycleRuns.scheduledAt,
        sentAt: lifecycleRuns.sentAt,
        reason: lifecycleRuns.reason,
        dedupeKey: lifecycleRuns.dedupeKey,
        variant: lifecycleRuns.variant,
        openedAt: lifecycleRuns.openedAt,
        clickedAt: lifecycleRuns.clickedAt,
        unsubscribedAt: lifecycleRuns.unsubscribedAt,
        stepId: lifecycleRuns.stepId,
        stepTitle: lifecycleSteps.title,
        stepCategory: lifecycleSteps.category,
        userEmail: users.email,
        userName: users.username,
      })
      .from(lifecycleRuns)
      .leftJoin(users, eq(users.id, lifecycleRuns.userId))
      .leftJoin(lifecycleSteps, eq(lifecycleSteps.id, lifecycleRuns.stepId))
      .orderBy(desc(lifecycleRuns.createdAt))
      .limit(80);

    const recentNotifications = await ctx.coreDb
      .select({
        id: notifications.id,
        userId: notifications.userId,
        title: notifications.title,
        type: notifications.type,
        route: notifications.route,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
        userEmail: users.email,
        userName: users.username,
      })
      .from(notifications)
      .leftJoin(users, eq(users.id, notifications.userId))
      .orderBy(desc(notifications.createdAt))
      .limit(200);

    const deliveries = await ctx.coreDb
      .select({
        id: notificationDeliveries.id,
        notificationId: notificationDeliveries.notificationId,
        channel: notificationDeliveries.channel,
        status: notificationDeliveries.status,
        reason: notificationDeliveries.reason,
        createdAt: notificationDeliveries.createdAt,
        title: notifications.title,
        userEmail: users.email,
        userName: users.username,
      })
      .from(notificationDeliveries)
      .leftJoin(notifications, eq(notifications.id, notificationDeliveries.notificationId))
      .leftJoin(users, eq(users.id, notifications.userId))
      .orderBy(desc(notificationDeliveries.createdAt))
      .limit(100);

    const runStats = sqlRows(await ctx.coreDb.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE "status" = 'SENT')::int AS sent,
        COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS failed,
        COUNT(*) FILTER (WHERE "status" = 'SENT' AND "createdAt" > now() - interval '1 day')::int AS sent24h,
        COUNT(*) FILTER (WHERE "status" = 'FAILED' AND "createdAt" > now() - interval '7 days')::int AS failed7d,
        COUNT(*) FILTER (WHERE "openedAt" IS NOT NULL)::int AS opened,
        COUNT(*) FILTER (WHERE "clickedAt" IS NOT NULL)::int AS clicked,
        COUNT(*) FILTER (WHERE "unsubscribedAt" IS NOT NULL)::int AS unsubscribed
      FROM "lifecycle_runs"
    `))[0] ?? {};
    const outboxStats = sqlRows(await ctx.coreDb.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE "status" = 'QUEUED')::int AS queued,
        COUNT(*) FILTER (WHERE "status" = 'FAILED')::int AS failed
      FROM "notifications_outbox" WHERE "type" = 'LIFECYCLE'
    `))[0] ?? {};
    const stepStats = sqlRows(await ctx.coreDb.execute(sql`
      SELECT "stepId",
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE "openedAt" IS NOT NULL)::int AS opened,
             COUNT(*) FILTER (WHERE "clickedAt" IS NOT NULL)::int AS clicked
        FROM "lifecycle_runs"
       GROUP BY "stepId"
    `));
    const abStats = sqlRows(await ctx.coreDb.execute(sql`
      SELECT "variant",
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE "openedAt" IS NOT NULL)::int AS opened,
             COUNT(*) FILTER (WHERE "clickedAt" IS NOT NULL)::int AS clicked
        FROM "lifecycle_runs"
       GROUP BY "variant"
       ORDER BY "variant"
    `));
    const audienceStats = sqlRows(await ctx.coreDb.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE COALESCE("sandbox", false) = false)::int AS total,
        COUNT(*) FILTER (WHERE COALESCE("sandbox", false) = false AND "emailNotifications" = true)::int AS emailOptIn
      FROM "users"
    `))[0] ?? {};

    return {
      journeys,
      steps,
      runs,
      recentNotifications,
      deliveries,
      stats: {
        journeys: journeys.length,
        activeSteps: steps.filter((s: { active: boolean }) => s.active).length,
        sent24h: Number(runStats.sent24h ?? 0),
        failed7d: Number(runStats.failed7d ?? 0),
        outboxQueued: Number(outboxStats.queued ?? 0),
        outboxFailed: Number(outboxStats.failed ?? 0),
        opened: Number(runStats.opened ?? 0),
        clicked: Number(runStats.clicked ?? 0),
        unsubscribed: Number(runStats.unsubscribed ?? 0),
        stepStats,
        abStats,
        users: Number(audienceStats.total ?? 0),
        emailOptIn: Number(audienceStats.emailOptIn ?? 0),
      },
    };
  }),

  lifecycleToggleJourney: godAdminProcedure
    .input(z.object({ journeyId: z.string().min(1), active: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const [updated] = await ctx.coreDb
        .update(lifecycleJourneys)
        .set({ active: input.active, updatedAt: new Date() })
        .where(eq(lifecycleJourneys.id, input.journeyId))
        .returning({ id: lifecycleJourneys.id, active: lifecycleJourneys.active });
      if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Journey no encontrado." });
      logAudit({
        userId: ctx.userId ?? null,
        action: input.active ? "LIFECYCLE_JOURNEY_ENABLED" : "LIFECYCLE_JOURNEY_DISABLED",
        resource: "lifecycle_journeys",
        resourceId: input.journeyId,
        details: { active: input.active },
      });
      return { success: true, journey: updated };
    }),

  lifecycleCreateStep: godAdminProcedure
    .input(z.object({
      journeyId: z.string().min(1),
      offsetHours: z.number().int().min(0).max(24 * 730),
      category: z.enum(["ONBOARDING", "PRODUCT", "MARKETING", "RETENTION", "WINBACK"]),
      title: z.string().trim().min(3).max(120),
      message: z.string().trim().min(10).max(600),
      route: z.string().trim().max(200).optional(),
      ctaLabel: z.string().trim().max(40).optional(),
      emailSubject: z.string().trim().max(120).optional(),
      emailSubjectB: z.string().trim().max(120).optional(),
      offsetHoursB: z.number().int().min(0).max(24 * 730).nullable().optional(),
      abSplit: z.number().int().min(0).max(100).optional(),
      transactionalEmail: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const [journey] = await ctx.coreDb
        .select({ id: lifecycleJourneys.id, name: lifecycleJourneys.name })
        .from(lifecycleJourneys)
        .where(eq(lifecycleJourneys.id, input.journeyId))
        .limit(1);
      if (!journey) throw new TRPCError({ code: "NOT_FOUND", message: "Journey no encontrado." });

      const [last] = await ctx.coreDb
        .select({ sortOrder: lifecycleSteps.sortOrder })
        .from(lifecycleSteps)
        .where(eq(lifecycleSteps.journeyId, input.journeyId))
        .orderBy(desc(lifecycleSteps.sortOrder))
        .limit(1);

      const [created] = await ctx.coreDb
        .insert(lifecycleSteps)
        .values({
          journeyId: input.journeyId,
          key: `custom_${crypto.randomUUID().slice(0, 8)}`,
          sortOrder: Number(last?.sortOrder ?? 0) + 1,
          offsetHours: input.offsetHours,
          category: input.category,
          title: input.title,
          message: input.message,
          route: input.route || null,
          ctaLabel: input.ctaLabel || null,
          emailSubject: input.emailSubject || null,
          emailSubjectB: input.emailSubjectB || null,
          offsetHoursB: input.offsetHoursB ?? null,
          abSplit: input.abSplit ?? 0,
          transactionalEmail: input.transactionalEmail ?? false,
          active: true,
        })
        .returning();
      if (!created) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudo crear el paso." });

      logAudit({
        userId: ctx.userId ?? null,
        action: "LIFECYCLE_STEP_CREATED",
        resource: "lifecycle_steps",
        resourceId: created.id,
        details: { journey: journey.name, title: input.title, offsetHours: input.offsetHours, category: input.category },
      });
      return { success: true, step: created };
    }),

  lifecycleUpdateStep: godAdminProcedure
    .input(z.object({
      stepId: z.string().min(1),
      offsetHours: z.number().int().min(0).max(24 * 730),
      category: z.enum(["ONBOARDING", "PRODUCT", "MARKETING", "RETENTION", "WINBACK"]),
      title: z.string().trim().min(3).max(120),
      message: z.string().trim().min(10).max(600),
      route: z.string().trim().max(200).optional(),
      ctaLabel: z.string().trim().max(40).optional(),
      emailSubject: z.string().trim().max(120).optional(),
      emailSubjectB: z.string().trim().max(120).optional(),
      offsetHoursB: z.number().int().min(0).max(24 * 730).nullable().optional(),
      abSplit: z.number().int().min(0).max(100).optional(),
      transactionalEmail: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const [updated] = await ctx.coreDb
        .update(lifecycleSteps)
        .set({
          offsetHours: input.offsetHours,
          category: input.category,
          title: input.title,
          message: input.message,
          route: input.route || null,
          ctaLabel: input.ctaLabel || null,
          emailSubject: input.emailSubject || null,
          emailSubjectB: input.emailSubjectB || null,
          offsetHoursB: input.offsetHoursB ?? null,
          abSplit: input.abSplit ?? 0,
          transactionalEmail: input.transactionalEmail ?? false,
          updatedAt: new Date(),
        })
        .where(eq(lifecycleSteps.id, input.stepId))
        .returning();
      if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Paso no encontrado." });
      logAudit({
        userId: ctx.userId ?? null,
        action: "LIFECYCLE_STEP_UPDATED",
        resource: "lifecycle_steps",
        resourceId: input.stepId,
        details: { title: input.title, offsetHours: input.offsetHours, category: input.category },
      });
      return { success: true, step: updated };
    }),

  lifecycleDeleteStep: godAdminProcedure
    .input(z.object({ stepId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const [deleted] = await ctx.coreDb
        .delete(lifecycleSteps)
        .where(eq(lifecycleSteps.id, input.stepId))
        .returning({ id: lifecycleSteps.id, title: lifecycleSteps.title });
      if (!deleted) throw new TRPCError({ code: "NOT_FOUND", message: "Paso no encontrado." });
      logAudit({
        userId: ctx.userId ?? null,
        action: "LIFECYCLE_STEP_DELETED",
        resource: "lifecycle_steps",
        resourceId: input.stepId,
        details: { title: deleted.title },
      });
      return { success: true };
    }),

  lifecycleToggleStep: godAdminProcedure
    .input(z.object({ stepId: z.string().min(1), active: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const [updated] = await ctx.coreDb
        .update(lifecycleSteps)
        .set({ active: input.active, updatedAt: new Date() })
        .where(eq(lifecycleSteps.id, input.stepId))
        .returning({ id: lifecycleSteps.id, active: lifecycleSteps.active });
      if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Paso no encontrado." });
      logAudit({
        userId: ctx.userId ?? null,
        action: input.active ? "LIFECYCLE_STEP_ENABLED" : "LIFECYCLE_STEP_DISABLED",
        resource: "lifecycle_steps",
        resourceId: input.stepId,
        details: { active: input.active },
      });
      return { success: true, step: updated };
    }),

  /**
   * ── Modelo de participación: POS o LITE (solo God) ────────────────────────
   *
   * Antes el modelo solo se podía fijar directo en la base: no había forma de
   * dar de alta un negocio Lite. Mismo candado que el resto de acciones
   * sensibles: allowlist God + 2FA + confirmación escrita + motivo auditado.
   * No se puede pasar a LITE con una caja abierta: el POS se bloquearía con el
   * turno a medias.
   */
  setBusinessParticipationModel: godAdminProcedure
    .input(
      z.object({
        businessId: z.string().min(1),
        model: z.enum(["POS", "LITE"]),
        confirmation: z.string().min(1),
        reason: z.string().trim().min(10).max(300),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const expected = input.model === "LITE" ? "CAMBIAR A LITE" : "CAMBIAR A POS";
      if (input.confirmation.trim().toUpperCase() !== expected) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `La confirmación debe ser exactamente: ${expected}`,
        });
      }

      const [biz] = await ctx.coreDb
        .select({
          id: ownedBusinesses.id,
          name: ownedBusinesses.name,
          model: ownedBusinesses.participationModel,
        })
        .from(ownedBusinesses)
        .where(eq(ownedBusinesses.id, input.businessId))
        .limit(1);
      if (!biz) throw new TRPCError({ code: "NOT_FOUND", message: "Negocio no encontrado." });
      if (biz.model === input.model) {
        return { success: true, unchanged: true, model: input.model };
      }

      if (input.model === "LITE") {
        const openShift = await ctx.restaurantDb
          .select({ id: cashShifts.id })
          .from(cashShifts)
          .innerJoin(branches, eq(branches.id, cashShifts.branchId))
          .innerJoin(restaurants, eq(restaurants.id, branches.restaurantId))
          .where(and(eq(restaurants.businessId, input.businessId), eq(cashShifts.status, "OPEN")))
          .limit(1);
        if (openShift.length > 0) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Este negocio tiene una caja abierta. Cierra el turno antes de cambiar a LITE.",
          });
        }
      }

      await ctx.coreDb
        .update(ownedBusinesses)
        .set({ participationModel: input.model })
        .where(eq(ownedBusinesses.id, input.businessId));

      logAudit({
        userId: ctx.userId ?? null,
        action: "BUSINESS_PARTICIPATION_MODEL_CHANGED",
        resource: "ownedBusinesses",
        resourceId: input.businessId,
        details: {
          businessName: biz.name,
          from: biz.model,
          to: input.model,
          reason: input.reason,
        },
      });

      return { success: true, unchanged: false, model: input.model };
    }),

  /**
   * ── Comisión de plataforma (solo God) ─────────────────────────────────────
   *
   * Es ingreso de Rabbitty, no una preferencia del inquilino: por eso **no** vive
   * en `updateRestaurant` (el afiliado podría ponerla en 0). El comercio la ve en
   * su panel sólo como lectura; encenderla o cambiarla es decisión de plataforma,
   * y debe existir en su anexo económico antes de activarla.
   */
  listPlatformCommissions: godAdminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.restaurantDb
      .select({
        restaurantId: restaurants.id,
        businessId: restaurants.businessId,
        name: restaurants.name,
        platformCommission: restaurants.platformCommission,
      })
      .from(restaurants)
      .orderBy(asc(restaurants.name));

    const bizRows = await ctx.coreDb
      .select({ id: ownedBusinesses.id, name: ownedBusinesses.name, status: ownedBusinesses.status })
      .from(ownedBusinesses);
    const bizById = new Map(bizRows.map((b) => [b.id, b]));

    return rows.map((r) => {
      const cfg = (r.platformCommission ?? {}) as {
        enabled?: boolean;
        pct?: number;
        appliesTo?: string;
        minFeeMxn?: number;
        notes?: string;
      };
      return {
        restaurantId: r.restaurantId,
        businessId: r.businessId,
        businessName: bizById.get(r.businessId)?.name ?? r.name,
        status: bizById.get(r.businessId)?.status ?? null,
        enabled: cfg.enabled === true,
        pct: typeof cfg.pct === "number" ? cfg.pct : 0.038,
        appliesTo: cfg.appliesTo === "ALL" ? "ALL" : "APP_ORDERS",
        minFeeMxn: cfg.minFeeMxn ?? 0,
        notes: cfg.notes ?? "",
      };
    });
  }),

  setPlatformCommission: godAdminProcedure
    .input(
      z.object({
        restaurantId: z.string(),
        enabled: z.boolean(),
        pct: z.number().min(0).max(0.3),
        appliesTo: z.enum(["APP_ORDERS", "ALL"]).default("APP_ORDERS"),
        minFeeMxn: z.number().min(0).max(500).default(0),
        notes: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const [rest] = await ctx.restaurantDb
        .select({ id: restaurants.id })
        .from(restaurants)
        .where(eq(restaurants.id, input.restaurantId))
        .limit(1);
      if (!rest) throw new TRPCError({ code: "NOT_FOUND", message: "Restaurante no encontrado" });

      const [before] = await ctx.restaurantDb
        .select({ businessId: restaurants.businessId })
        .from(restaurants)
        .where(eq(restaurants.id, input.restaurantId))
        .limit(1);

      // ── No se puede encender sin contrato aceptado ──
      // La comisión es un cobro: exige que el negocio haya aceptado el Anexo de
      // Pagos en su versión vigente. Apagarla siempre se permite.
      if (input.enabled) {
        if (!before?.businessId) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "El restaurante no tiene negocio asociado; no se puede activar la comisión.",
          });
        }
        const rows = (await ctx.coreDb
          .execute(
            sql`SELECT "version" FROM "business_consents"
                WHERE "businessId" = ${before.businessId} AND "doc" = 'PAYMENTS'
                ORDER BY "acceptedAt" DESC LIMIT 1`,
          )
          .catch(() => ({ rows: [] as Array<{ version: string }> }))) as
          | { rows?: Array<{ version: string }> }
          | Array<{ version: string }>;
        const list = Array.isArray(rows) ? rows : rows.rows ?? [];
        const acceptedVersion = list[0]?.version ?? null;

        if (acceptedVersion !== LEGAL_VERSION) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: `El negocio debe aceptar el Anexo de Pagos versión ${LEGAL_VERSION} antes de activar la comisión (aceptó: ${acceptedVersion ?? "ninguna"}).`,
          });
        }
      }

      const actorId = ctx.userId ?? null;
      const actorEmail = ctx.user?.email ?? null;

      await ctx.restaurantDb
        .update(restaurants)
        .set({
          platformCommission: {
            enabled: input.enabled,
            pct: input.pct,
            appliesTo: input.appliesTo,
            minFeeMxn: input.minFeeMxn,
            notes: input.notes ?? "",
            updatedBy: actorEmail ?? actorId ?? "god",
            updatedAt: new Date().toISOString(),
          },
        })
        .where(eq(restaurants.id, input.restaurantId));

      // Bitácora: quién cambió la tarifa y a qué valor. Sin esto, un cambio de
      // 3.8 % a 0.5 % no dejaba rastro.
      await ctx.restaurantDb
        .insert(platformCommissionHistory)
        .values({
          restaurantId: input.restaurantId,
          businessId: before?.businessId ?? null,
          enabled: input.enabled,
          pct: input.pct,
          appliesTo: input.appliesTo,
          minFeeMxn: input.minFeeMxn,
          actorId,
          actorEmail,
        })
        .catch((auditErr: unknown) => {
          console.warn("[god] no se pudo registrar la bitácora de comisión:", auditErr);
        });

      return { success: true };
    }),

  // ── Link de re-onboarding de un afiliado existente (token de un solo uso) ──
  createReonboardingLink: godAdminProcedure
    .input(z.object({ affiliateId: z.string(), expiresInDays: z.number().min(1).max(30).default(7) }))
    .mutation(async ({ ctx, input }) => {
      const [biz] = await ctx.coreDb
        .select({ id: ownedBusinesses.id, name: ownedBusinesses.name })
        .from(ownedBusinesses)
        .where(eq(ownedBusinesses.id, input.affiliateId))
        .limit(1);
      if (!biz) throw new TRPCError({ code: "NOT_FOUND", message: "Afiliado no encontrado" });

      const token = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const expiresAt = new Date(Date.now() + input.expiresInDays * 86_400_000);

      await ctx.coreDb.insert(affiliateReonboardingTokens).values({
        affiliateId: input.affiliateId,
        tokenHash,
        expiresAt,
        createdBy: String(ctx.userId ?? "god_admin"),
        metadata: { businessName: biz.name, source: "god_tenants" },
      });

      const base =
        process.env.NEXT_PUBLIC_LANDING_URL ||
        process.env.LANDING_URL ||
        "https://rabbitty.me";
      const url = `${base.replace(/\/$/, "")}/re-onboarding/${token}`;

      await ctx.coreDb.insert(auditEntries).values({
        userId: ctx.userId ?? null,
        action: "AFFILIATE_REONBOARDING_LINK_CREATED",
        resource: "affiliateReonboardingTokens",
        resourceId: input.affiliateId,
        details: JSON.stringify({ businessName: biz.name, expiresAt: expiresAt.toISOString() }),
      });

      return { ok: true, url, expiresAt };
    }),

  // ── Crear Afiliado Prueba (1 clic): usuario + negocio + restaurante + sucursal + menú seed ──
  createTestAffiliate: godAdminProcedure
    .input(
      z.object({
        name: z.string().min(2).max(60),
        category: z.string().min(2).max(40).default("Cafetería"),
        rewardPercentage: z.number().min(1).max(50).default(12),
        package: z.enum(["STARTER", "GROWTH", "PRO"]).default("STARTER"),
        creditLimit: z.number().min(0).max(100000).default(500),
        ownerEmail: z.string().email().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const slug = `test-${input.name.toLowerCase().replace(/[^a-z0-9]/g, "")}-${Date.now().toString(36)}`;
      const ownerEmail = (input.ownerEmail || `${slug}@test.rabbitty.me`).toLowerCase();

      // 1. Usuario core de prueba
      const [testOwner] = await ctx.coreDb
        .insert(users)
        .values({
          id: crypto.randomUUID(),
          email: ownerEmail,
          firstName: input.name.slice(0, 30),
          lastName: "(Prueba)",
          username: slug.slice(0, 20),
          role: "AFFILIATE",
        })
        .returning({ id: users.id, email: users.email });
      if (!testOwner) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudo crear el usuario de prueba" });

      // 2. Negocio APPROVED
      const [biz] = await ctx.coreDb
        .insert(ownedBusinesses)
        .values({
          name: input.name,
          slug,
          category: input.category,
          status: "APPROVED",
          ownerId: testOwner.id,
          package: input.package,
          creditLimit: input.creditLimit,
          creditUsed: 0,
          bunzBalance: 0,
          rewardPercentage: input.rewardPercentage,
          description: `Afiliado de prueba creado por God Admin`,
          address: `${input.name} (sucursal prueba)`,
          lat: 0,
          lng: 0,
        })
        .returning({ id: ownedBusinesses.id, name: ownedBusinesses.name });
      if (!biz) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudo crear el negocio" });

      // 3. Restaurante + sucursal operativa
      const [rest] = await ctx.restaurantDb
        .insert(restaurants)
        .values({
          name: input.name,
          businessId: biz.id,
          slug,
          // Espejar el % del negocio desde el día 0: el POS cobra con
          // restaurants.defaultRewardRate (lookupRabbitter/payOrder leen de aquí).
          // Sin esto, cada tenant nace con business % ≠ restaurant %.
          defaultRewardRate: input.rewardPercentage,
        })
        .returning({ id: restaurants.id });
      if (!rest) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudo crear el restaurante" });

      const [branch] = await ctx.restaurantDb
        .insert(branches)
        .values({
          name: `Sucursal ${input.name}`,
          restaurantId: rest.id,
          address: `${input.name} (sucursal prueba)`,
          lat: 0,
          lng: 0,
          isActive: true,
        })
        .returning({ id: branches.id, name: branches.name });
      if (!branch) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "No se pudo crear la sucursal" });

      // 4. Menú seed mínimo (2 categorías, 4 platillos) para que el POS funcione
      const cats = await ctx.restaurantDb
        .insert(menuCategories)
        .values([
          { branchId: branch.id, name: "Bebidas", sortOrder: 1 },
          { branchId: branch.id, name: "Comida", sortOrder: 2 },
        ])
        .returning({ id: menuCategories.id, name: menuCategories.name });
      const drinkCat = cats.find((c) => c.name === "Bebidas");
      const foodCat = cats.find((c) => c.name === "Comida");
      if (drinkCat && foodCat) {
        await ctx.restaurantDb.insert(menuItems).values([
          { branchId: branch.id, categoryId: drinkCat.id, name: "Café Americano", price: 55 },
          { branchId: branch.id, categoryId: drinkCat.id, name: "Capuccino", price: 65 },
          { branchId: branch.id, categoryId: foodCat.id, name: "Panini", price: 95 },
          { branchId: branch.id, categoryId: foodCat.id, name: "Ensalada", price: 85 },
        ]);
      }

      // 5. 4 mesas con QR listo
      await ctx.restaurantDb.insert(tablesTable).values(
        [1, 2, 3, 4].map((n) => ({
          branchId: branch.id,
          number: n,
          capacity: 4,
        }))
      );

      return { businessId: biz.id, businessName: biz.name, ownerEmail, branchId: branch.id, branchName: branch.name, slug };
    }),

  // ── Ecosistema: métricas de investor (port del AdminPanel móvil) ──
  getEcosystemMetrics: godAdminProcedure.query(async ({ ctx }) => {
    const [bizStats] = await ctx.coreDb
      .select({
        totalBusinesses: sql<number>`COUNT(*)`,
        activeBusinesses: sql<number>`COUNT(*) FILTER (WHERE status = 'ACTIVE' OR status = 'APPROVED')`,
        pendingBusinesses: sql<number>`COUNT(*) FILTER (WHERE status = 'PENDING' OR status = 'PENDING_VERIFICATION')`,
        totalCreditLimit: sql<number>`COALESCE(SUM("creditLimit"), 0)`,
        totalCreditUsed: sql<number>`COALESCE(SUM("creditUsed"), 0)`,
      })
      .from(ownedBusinesses);

    const [userStats] = await ctx.coreDb
      .select({
        totalUsers: sql<number>`COUNT(*)`,
        totalBunzEarned: sql<number>`COALESCE(SUM("totalBunzEarned"), 0)`,
        totalBunzSpent: sql<number>`COALESCE(SUM("totalBunzSpent"), 0)`,
      })
      .from(users);

    const [ledgerStats] = await ctx.coreDb
      .select({
        totalEarned: sql<number>`COALESCE(SUM("amountUnits") FILTER (WHERE type = 'EARN'), 0)`,
        countEarned: sql<number>`COUNT(*) FILTER (WHERE type = 'EARN')`,
        totalSpent: sql<number>`COALESCE(SUM("amountUnits") FILTER (WHERE type = 'SPEND'), 0)`,
        countSpent: sql<number>`COUNT(*) FILTER (WHERE type = 'SPEND')`,
        totalTransfers: sql<number>`COALESCE(SUM("amountUnits") FILTER (WHERE type = 'TRANSFER'), 0)`,
        countTransfers: sql<number>`COUNT(*) FILTER (WHERE type = 'TRANSFER')`,
      })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.sandbox, false));

    const businessesBreakdown = await ctx.coreDb
      .select({
        id: ownedBusinesses.id,
        name: ownedBusinesses.name,
        category: ownedBusinesses.category,
        status: ownedBusinesses.status,
        creditLimit: ownedBusinesses.creditLimit,
        creditUsed: ownedBusinesses.creditUsed,
        createdAt: ownedBusinesses.createdAt,
      })
      .from(ownedBusinesses)
      .orderBy(desc(ownedBusinesses.createdAt))
      .limit(50);

    const recentLedger = await ctx.coreDb
      .select({
        id: ledgerEntries.id,
        payer: ledgerEntries.payerSubjectId,
        payee: ledgerEntries.payeeSubjectId,
        amount: ledgerEntries.amount,
        type: ledgerEntries.type,
        createdAt: ledgerEntries.createdAt,
      })
      .from(ledgerEntries)
      .orderBy(desc(ledgerEntries.createdAt))
      .limit(15);

    const recentTxns = await ctx.coreDb
      .select({ count: sql<number>`COUNT(*)` })
      .from(transactions)
      .where(gte(transactions.createdAt, sql`NOW() - INTERVAL '30 days'`));

    return {
      businesses: {
        total: Number(bizStats?.totalBusinesses || 0),
        active: Number(bizStats?.activeBusinesses || 0),
        pending: Number(bizStats?.pendingBusinesses || 0),
        totalCreditLimit: Number(bizStats?.totalCreditLimit || 0),
        totalCreditUsed: Number(bizStats?.totalCreditUsed || 0),
      },
      rabbitters: {
        total: Number(userStats?.totalUsers || 0),
        totalBunzEarned: Number(userStats?.totalBunzEarned || 0),
        totalBunzSpent: Number(userStats?.totalBunzSpent || 0),
        circulatingSupply: Number(userStats?.totalBunzEarned || 0) - Number(userStats?.totalBunzSpent || 0),
      },
      ledger: {
        rewardsGiven: Number(ledgerStats?.totalEarned || 0),
        rewardsCount: Number(ledgerStats?.countEarned || 0),
        redemptionsSpent: Number(ledgerStats?.totalSpent || 0),
        redemptionsCount: Number(ledgerStats?.countSpent || 0),
        transfersP2P: Number(ledgerStats?.totalTransfers || 0),
        transfersCount: Number(ledgerStats?.countTransfers || 0),
      },
      monthlyTxns: Number(recentTxns[0]?.count || 0),
      businessesBreakdown,
      recentLedger,
    };
  }),

  // ── Aprovisionamiento del plan "Analíticas Pro" por restaurante (God) ──
  listAnalyticsTenants: godAdminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.restaurantDb
      .select({
        id: restaurants.id,
        name: restaurants.name,
        currency: restaurants.currency,
        analyticsProEnabled: restaurants.analyticsProEnabled,
        showUsdTicket: restaurants.showUsdTicket,
        createdAt: restaurants.createdAt,
      })
      .from(restaurants)
      .orderBy(desc(restaurants.createdAt));

    // Branches por restaurante (para mostrar tamaño de flota)
    const branchCounts = await ctx.restaurantDb
      .select({ restaurantId: branches.restaurantId, count: sql<number>`COUNT(*)` })
      .from(branches)
      .groupBy(branches.restaurantId);
    const bcMap = new Map(branchCounts.map((r) => [r.restaurantId, Number(r.count)]));

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      currency: r.currency,
      branchCount: bcMap.get(r.id) ?? 0,
      analyticsProEnabled: Boolean(r.analyticsProEnabled),
      showUsdTicket: Boolean(r.showUsdTicket),
      createdAt: r.createdAt,
    }));
  }),

  /** Conceder/quitar el plan Analíticas Pro de un restaurante (sin importar facturación aún). */
  setAnalyticsPro: godAdminProcedure
    .input(z.object({ restaurantId: z.string(), enabled: z.boolean(), note: z.string().optional() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.restaurantDb
        .update(restaurants)
        .set({ analyticsProEnabled: input.enabled })
        .where(eq(restaurants.id, input.restaurantId));
      console.log(`[GOD_PROVISION] Analíticas Pro ${input.enabled ? "ACTIVADO" : "DESACTIVADO"} para ${input.restaurantId}${input.note ? ` — ${input.note}` : ""}`);
      return { success: true, restaurantId: input.restaurantId, enabled: input.enabled };
    }),

  // ── MÉTRICAS DE PAGO: ¿cómo pagan los clientes? (métodos, mix, funnel, tips) ──
  getPaymentMetrics: godAdminProcedure
    .input(z.object({ days: z.number().int().min(7).max(365).default(30) }))
    .query(async ({ ctx, input }) => {
      const window = sql`NOW() - (INTERVAL '1 day' * ${input.days})`;

      // Mix por método de pago (orders pagadas → payments COMPLETED)
      const byMethod = await ctx.restaurantDb
        .select({
          method: payments.method,
          count: sql<number>`COUNT(*)`,
          total: sql<number>`COALESCE(SUM(${payments.amount}), 0)`,
          avg: sql<number>`COALESCE(AVG(${payments.amount}), 0)`,
        })
        .from(payments)
        .where(and(settledPaymentStatuses(), gte(payments.createdAt, window)))
        .groupBy(payments.method)
        .orderBy(desc(sql`COALESCE(SUM(${payments.amount}), 0)`));

      const totalAmount = Number(byMethod.reduce((s: number, r: { total: unknown }) => s + Number(r.total), 0));
      const totalCount = byMethod.reduce((s: number, r: { count: unknown }) => s + Number(r.count), 0);

      // Verificación de pago (humano vs webhook)
      const byVerification = await ctx.restaurantDb
        .select({
          verification: payments.verificationMethod,
          count: sql<number>`COUNT(*)`,
        })
        .from(payments)
        .where(and(settledPaymentStatuses(), gte(payments.createdAt, window)))
        .groupBy(payments.verificationMethod);

      // Intents: funnel de conversión del cobro digital
      const intentFunnel = await ctx.restaurantDb
        .select({ status: paymentIntents.status, count: sql<number>`COUNT(*)` })
        .from(paymentIntents)
        .where(gte(paymentIntents.createdAt, window))
        .groupBy(paymentIntents.status)
        .orderBy(desc(sql`COUNT(*)`));
      const intentsByStatus = intentFunnel.reduce<Record<string, number>>((acc, r) => {
        acc[r.status] = Number(r.count);
        return acc;
      }, {});
      const intentsTotal = intentFunnel.reduce((s, r) => s + Number(r.count), 0);

      // Abandoned checkout: intents vivos pero ya expirados (nunca pagaron)
      const abandoned = await ctx.restaurantDb
        .select({ count: sql<number>`COUNT(*)` })
        .from(paymentIntents)
        .where(and(
          inArray(paymentIntents.status, ["PENDING_PAYMENT", "REQUIRES_ACTION"]),
          lt(paymentIntents.createdAt, sql`NOW() - INTERVAL '2 hours'`)
        ));

      // Propinas
      const [tipStats] = await ctx.restaurantDb
        .select({
          ordersWithTip: sql<number>`COUNT(*) FILTER (WHERE ${orders.tip} > 0)`,
          totalTip: sql<number>`COALESCE(SUM(${orders.tip}), 0)`,
        })
        .from(orders)
        .where(and(inArray(orders.status, ["COMPLETED", "PAID"]), gte(orders.createdAt, window)));

      // Mix por semana (últimas 12 semanas) para trend
      const weekly = await ctx.restaurantDb
        .select({
          week: sql<string>`to_char(date_trunc('week', ${payments.createdAt}), 'DD Mon')`,
          method: payments.method,
          total: sql<number>`COALESCE(SUM(${payments.amount}), 0)`,
        })
        .from(payments)
        .where(and(settledPaymentStatuses(), gte(payments.createdAt, sql`NOW() - (INTERVAL '1 day' * 84)`)))
        .groupBy(sql`date_trunc('week', ${payments.createdAt})`, payments.method)
        .orderBy(sql`date_trunc('week', ${payments.createdAt})`);

      return {
        windowDays: input.days,
        byMethod: byMethod.map((r) => ({
          method: r.method,
          count: Number(r.count),
          total: Number(r.total),
          avg: Number(r.avg),
          share: totalAmount > 0 ? Math.round((Number(r.total) / totalAmount) * 1000) / 10 : 0,
        })),
        totalCount,
        totalAmount,
        byVerification: byVerification.map((r) => ({ verification: r.verification, count: Number(r.count) })),
        intents: {
          total: intentsTotal,
          byStatus: intentsByStatus,
          ...(() => {
            const s = intentsByStatus;
            const settled = (s["SUCCEEDED"] ?? 0) + (s["SETTLED"] ?? 0) + (s["PROCESSING"] ?? 0);
            const failed = (s["EXPIRED"] ?? 0) + (s["CANCELLED"] ?? 0) + (s["FAILED"] ?? 0);
            const conversion = intentsTotal > 0 ? Math.round((settled / intentsTotal) * 1000) / 10 : 0;
            return { settled, failed, conversion, abandoned: Number(abandoned[0]?.count || 0) };
          })(),
        },
        tips: {
          ordersWithTip: Number(tipStats?.ordersWithTip || 0),
          totalTip: Number(tipStats?.totalTip || 0),
        },
        weekly: weekly.map((r) => ({ week: r.week, method: r.method, total: Number(r.total) })),
      };
    }),

  // ── SEGURIDAD DE CUENTAS: una cuenta por número, dedupe identidad ──
  getAccountSecurity: godAdminProcedure.query(async ({ ctx }) => {
    const [totals] = await ctx.coreDb
      .select({
        totalUsers: sql<number>`COUNT(*)`,
        withPhone: sql<number>`COUNT(*) FILTER (WHERE ${users.phoneNumber} IS NOT NULL)`,
        withTelegram: sql<number>`COUNT(*) FILTER (WHERE ${users.telegramId} IS NOT NULL)`,
        withEmail: sql<number>`COUNT(*) FILTER (WHERE ${users.email} IS NOT NULL)`,
        withUsername: sql<number>`COUNT(*) FILTER (WHERE ${users.username} IS NOT NULL)`,
        noIdentity: sql<number>`COUNT(*) FILTER (WHERE ${users.phoneNumber} IS NULL AND ${users.telegramId} IS NULL AND ${users.email} IS NULL)`,
        last7: sql<number>`COUNT(*) FILTER (WHERE ${users.createdAt} >= NOW() - INTERVAL '7 days')`,
        last30: sql<number>`COUNT(*) FILTER (WHERE ${users.createdAt} >= NOW() - INTERVAL '30 days')`,
        affiliates: sql<number>`COUNT(*) FILTER (WHERE ${users.role} = 'AFFILIATE')`,
      })
      .from(users);

    // Cuentas huérfanas/OTP-only: sin identidad real ni username (no pueden ser reclamadas)
    const orphanAccounts = await ctx.coreDb
      .select({
        id: users.id,
        username: users.username,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(
        sql`${users.phoneNumber} IS NULL OR BTRIM(${users.phoneNumber}) = ''`,
        sql`${users.telegramId} IS NULL`,
        sql`${users.email} IS NULL OR BTRIM(${users.email}) = ''`
      ))
      .orderBy(desc(users.createdAt))
      .limit(20);

    // Normalización de identidad: números duplicados tras limpiar (+52, espacios, guiones)
    const dupPhones = await ctx.coreDb.execute(sql`
      SELECT regexp_replace(COALESCE("phoneNumber",''), '[^0-9]', '', 'g') AS digits, COUNT(*) AS n
      FROM "users"
      WHERE "phoneNumber" IS NOT NULL AND BTRIM(regexp_replace(COALESCE("phoneNumber",''), '[^0-9]', '', 'g')) <> ''
      GROUP BY digits HAVING COUNT(*) > 1
      ORDER BY n DESC LIMIT 10`);

    // Uniqueness real a nivel DB (índices únicos existen o no)
    const uniqueIndexes = await ctx.coreDb.execute(sql`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'users' AND indexdef ILIKE '%UNIQUE%'

      ORDER BY indexname`).then((r: unknown) => ((r as { rows?: unknown[] }).rows ?? r) as Array<{ indexname: string }>);

    // ── Investigación de MULTI-CUENTA: vinculación de identidades ──
    // a) Gmail normalizado: Google ignora puntos y todo lo que va tras '+' en
    //    el inbox → marco.del.toro+3@gmail.com ES marcodeltoro@gmail.com
    const gmailClusters = await ctx.coreDb.execute(sql`
      SELECT
        regexp_replace(split_part(regexp_replace(LOWER("email"), '\\.gmail', 'gmail'), '@', 1), '\\.', '', 'g') AS inbox,
        (regexp_match(LOWER("email"), '\\+([^@]+)@'))[1] AS alias_tag,
        COUNT(*) AS n,
        string_agg(COALESCE("username", LEFT(id, 8)), ', ') AS accounts
      FROM "users"
      WHERE "email" ILIKE '%@gmail.com' OR "email" ILIKE '%@googlemail.com'
      GROUP BY 1, 2
      HAVING COUNT(*) > 1
      ORDER BY n DESC LIMIT 10`);
    // b) Misma IP confiable usada por distintas cuentas (mismo hogar/dispositivo)
    const ipSharing = await ctx.coreDb.execute(sql`
      SELECT t."ipAddress" AS ip, COUNT(DISTINCT t."userId") AS n,
             string_agg(DISTINCT COALESCE(u."username", LEFT(u.id, 8)), ', ') AS accounts
      FROM "trustedSessions" t LEFT JOIN "users" u ON u.id = t."userId"
      WHERE t."ipAddress" IS NOT NULL AND BTRIM(t."ipAddress") <> ''
      GROUP BY t."ipAddress"
      HAVING COUNT(DISTINCT t."userId") > 1
      ORDER BY n DESC LIMIT 10`);
    // c) Mismo dispositivo (deviceName + userAgent) con varias cuentas
    const deviceSharing = await ctx.coreDb.execute(sql`
      SELECT COALESCE(t."deviceName", '?') AS device, LEFT(COALESCE(t."userAgent", '?'), 60) AS agent,
             COUNT(DISTINCT t."userId") AS n,
             string_agg(DISTINCT COALESCE(u."username", LEFT(u.id, 8)), ', ') AS accounts
      FROM "trustedSessions" t LEFT JOIN "users" u ON u.id = t."userId"
      GROUP BY device, agent
      HAVING COUNT(DISTINCT t."userId") > 1
      ORDER BY n DESC LIMIT 10`);
    // d) Push token físico re-registrado bajo otra cuenta: MISMO teléfono
    const tokenHistory = await ctx.coreDb.execute(sql`
      SELECT LEFT(p.token, 24) AS token_prefix, COUNT(DISTINCT u.id) AS n,
             string_agg(DISTINCT COALESCE(u."username", LEFT(u.id, 8)), ', ') AS accounts
      FROM "pushDevices" p LEFT JOIN "users" u ON u.id = p."userId"
      WHERE p.token IS NOT NULL
      GROUP BY p.token HAVING COUNT(DISTINCT u.id) > 1 LIMIT 5`);
    // e) Reciben en la MISMA wallet TON (hard signal de misma persona)
    const walletClusters = await ctx.coreDb.execute(sql`
      SELECT l."payeeSubjectId" AS subject, COUNT(*) AS n
      FROM "ledger_entries" l
      WHERE l."type" = 'TRANSFER'
      GROUP BY subject
      HAVING COUNT(*) >= 10 LIMIT 5`);

    const unwrap = (r: unknown) => ((r as { rows?: unknown[] }).rows ?? r) as Array<Record<string, unknown>>;

    return {
      totals: {
        totalUsers: Number(totals?.totalUsers || 0),
        withPhone: Number(totals?.withPhone || 0),
        withTelegram: Number(totals?.withTelegram || 0),
        withEmail: Number(totals?.withEmail || 0),
        withUsername: Number(totals?.withUsername || 0),
        noIdentity: Number(totals?.noIdentity || 0),
        newLast7: Number(totals?.last7 || 0),
        newLast30: Number(totals?.last30 || 0),
        affiliates: Number(totals?.affiliates || 0),
      },
      // Una cuenta por número: garantizado por UNIQUE de phoneNumber en DB
      oneAccountPerPhone: {
        enforced: uniqueIndexes.some((i) => i.indexname.includes("phoneNumber")),
        indexes: uniqueIndexes.map((i) => i.indexname),
        duplicatePhonesAfterNormalize: unwrap(dupPhones),
      },
      orphanAccounts: orphanAccounts.map((u) => ({
        id: u.id,
        username: u.username,
        createdAt: u.createdAt,
      })),
      identityLinkSignals: {
        gmailClusters: unwrap(gmailClusters),
        ipSharing: unwrap(ipSharing),
        deviceSharing: unwrap(deviceSharing),
        tokenHistory: unwrap(tokenHistory),
        walletClusters: unwrap(walletClusters),
      },
    };
  }),

  // ── RABBITTER TRUST & ENGAGEMENT (F2, SHADOW) ─────────────────────────────
  // Score de confiabilidad del comensal: pagos completados vs abandonados,
  // tabs huérfanas (diagnóstico), disciplina de canjes y presencia honesta.
  // Todo SHADOW: nunca operativo, nunca visible al cliente, jamás sanciona.
  getRabbitterTrustShadow: godAdminProcedure
    .input(z.object({
      subjectId: z.string().min(1),
      lookbackDays: z.number().int().min(7).max(365).default(90),
      persist: z.boolean().default(false),
    }))
    .query(async ({ ctx, input }) => {
      const days = input.lookbackDays;

      // 1) Intent de pago cerrados asignados al sujeto (payer)
      //    D-8: dos vocabularios conviven — SUCCEEDED (tarjeta/Stripe) y SETTLED
      //    (Bunz/QR). Ambos significan "pagado"; contarlos por separado dejaba
      //    invisibles los pagos con Bunz.
      const intentsRes: any = await ctx.restaurantDb.execute(sql`
        SELECT status, COUNT(*)::int AS n
        FROM "payment_intents"
        WHERE "payerSubjectId" = ${input.subjectId}
          AND status IN ('SUCCEEDED','SETTLED','FAILED','CANCELLED','EXPIRED')
          AND "createdAt" >= now() - (${days} || ' days')::interval
        GROUP BY status`);
      const byStatus: Record<string, number> = {};
      for (const r of sqlRows(intentsRes)) byStatus[String(r.status)] = Number(r.n);
      const payments: TrustPaymentsInput = {
        succeeded: (byStatus.SUCCEEDED ?? 0) + (byStatus.SETTLED ?? 0),
        failed: byStatus.FAILED ?? 0,
        cancelled: byStatus.CANCELLED ?? 0,
        expired: byStatus.EXPIRED ?? 0,
        // D-8 · atribución de abandono (heurística declarada en trustRules):
        // EXPIRED → usuario · FAILED → fricción del proveedor · CANCELLED → desconocido.
        abandonment: {
          user: byStatus.EXPIRED ?? 0,
          friction: byStatus.FAILED ?? 0,
          system: 0,
          unknown: byStatus.CANCELLED ?? 0,
        },
      };

      // 2) Tabs huérfanas (STALE_TAB) vs liquidación normal del sujeto — diagnóstico
      //    (el actor tipo cliente/operador queda pendiente de D-7 por diseñar)
      const tabsRes: any = await ctx.restaurantDb.execute(sql`
        SELECT
          COUNT(*) FILTER (WHERE o."voidReason" = 'STALE_TAB')::int AS stale,
          COUNT(*) FILTER (WHERE o.status IN ('COMPLETED','PAID'))::int AS completed
        FROM "orders" o
        WHERE o."customerId" = ${input.subjectId}
          AND (o.status IN ('COMPLETED','PAID')
               OR (o."voidReason" = 'STALE_TAB' AND o."createdAt" >= now() - (${days} || ' days')::interval))`);

      // 3) Disciplina de canjes (EARN vs SPEND, Bunz en la ventana)
      //    Los EARN del comensal viven con payee=usr_{id}; los SPEND con payer=usr_{id}
      //    (los pagos de negocio llevan el subject del comercio como payer).
      const ledgerRes: any = await ctx.restaurantDb.execute(sql`
        SELECT type,
               COUNT(*)::int AS n,
               COALESCE(SUM(l.amount), 0) AS total
        FROM "ledger_entries" l
        WHERE (l.currency = 'BUNZ')
          AND l.type IN ('EARN','SPEND')
          AND l."createdAt" >= now() - (${days} || ' days')::interval
          AND (
              (l.type = 'EARN' AND l."payeeSubjectId" IN (${input.subjectId}, ${'usr_' + input.subjectId}))
           OR (l.type = 'SPEND' AND l."payerSubjectId" IN (${input.subjectId}, ${'usr_' + input.subjectId}))
          )
          AND NOT (${input.subjectId} ILIKE 'usr_%')
        GROUP BY type`);
      const earnRow = sqlRows(ledgerRes).find((r) => r.type === "EARN");
      const spendRow = sqlRows(ledgerRes).find((r) => r.type === "SPEND");
      const earnBunz = Number(earnRow?.total ?? 0);
      const spendBunz = Number(spendRow?.total ?? 0);
      const entryCount = Number(earnRow?.n ?? 0) + Number(spendRow?.n ?? 0);

      // 4) Presencia honesta core (source: gps | scan | geofence cuando llegue)
      const presenceRows = await ctx.coreDb
        .select({ source: presenceSessions.source, n: sql<number>`COUNT(*)::int` })
        .from(presenceSessions)
        .where(and(
          eq(presenceSessions.userId, input.subjectId),
          gte(presenceSessions.startedAt, sql`now() - (${days} || ' days')::interval`)
        ))
        .groupBy(presenceSessions.source);
      const knownSources = new Set<string>(["gps", "scan", "geofence"]);
      const sessionsBySource = { gps: 0, scan: 0, geofence: 0, other: 0 } as { gps: number; scan: number; geofence: number; other: number };
      for (const row of presenceRows) {
        const src = (knownSources.has(row.source) ? row.source : "other") as "gps" | "scan" | "geofence" | "other";
        sessionsBySource[src] = (sessionsBySource[src] ?? 0) + Number(row.n);
      }

      // 5) Señales de revisión multi-cuenta (Regla de oro §2: solo marcan)
      const gmailRes: any = await ctx.coreDb.execute(sql`
        SELECT COUNT(*)::int AS n FROM "users" u1
        WHERE u1.id = ${input.subjectId}
          AND LOWER(u1."email") LIKE '%gmail.com'
          AND EXISTS (
            SELECT 1 FROM "users" u2
            WHERE u2.id <> u1.id
              AND LOWER(u2."email") LIKE '%gmail.com'
              AND regexp_replace(SPLIT_PART(LOWER(u2."email"), '@', 1), '\\.', '', 'g')
                = regexp_replace(SPLIT_PART(LOWER(u1."email"), '@', 1), '\\.', '', 'g')
          )`);
      const ipRes: any = await ctx.coreDb.execute(sql`
        SELECT COUNT(DISTINCT t2."userId")::int AS n
        FROM "trustedSessions" t1
        JOIN "trustedSessions" t2 ON t2."ipAddress" = t1."ipAddress" AND t2."userId" <> t1."userId"
        WHERE t1."userId" = ${input.subjectId} AND t1."ipAddress" IS NOT NULL`);
      const deviceRes: any = await ctx.coreDb.execute(sql`
        SELECT COUNT(DISTINCT t2."userId")::int AS n
        FROM "trustedSessions" t1
        JOIN "trustedSessions" t2
          ON COALESCE(t2."deviceName", '?') = COALESCE(t1."deviceName", '?')
         AND COALESCE(t2."userAgent", '?') = COALESCE(t1."userAgent", '?')
         AND t2."userId" <> t1."userId"
        WHERE t1."userId" = ${input.subjectId}`);
      const tokenRes: any = await ctx.coreDb.execute(sql`
        SELECT COUNT(DISTINCT u2.id)::int AS n
        FROM "pushDevices" p1
        JOIN "pushDevices" p2 ON p2.token = p1.token AND p2."userId" <> p1."userId"
        LEFT JOIN "users" u2 ON u2.id = p2."userId"
        WHERE p1."userId" = ${input.subjectId} AND p1.token IS NOT NULL`);

      const reviewFlags = {
        gmailCluster: Number(sqlRows(gmailRes)[0]?.n ?? 0) > 0,
        ipSharing: Number(sqlRows(ipRes)[0]?.n ?? 0) > 0,
        deviceSharing: Number(sqlRows(deviceRes)[0]?.n ?? 0) > 0,
        pushTokenSharing: Number(sqlRows(tokenRes)[0]?.n ?? 0) > 0,
        ledgerSuspect: false as boolean,
      };

      const trust = computeTrustShadow({
        payments,
        tabs: { stale: Number(sqlRows(tabsRes)[0]?.stale ?? 0), completed: Number(sqlRows(tabsRes)[0]?.completed ?? 0) },
        ledger: { earnBunz, spendBunz, entryCount },
        presence: { sessionsBySource },
      });
      reviewFlags.ledgerSuspect = trust.components.ledger.notes?.suspect === true;
      const reviewFlag = Object.values(reviewFlags).some(Boolean);

      const result = {
        subjectId: input.subjectId,
        lookbackDays: days,
        score: trust.score,
        confidence: trust.confidence,
        sampleN: trust.sampleN,
        components: trust.components,
        insufficient: trust.insufficient,
        method: trust.method,
        reviewFlags,
        reviewFlag,
      };

      if (input.persist) {
        await ctx.restaurantDb.insert(rabbitterScoreShadow).values({
          subjectId: input.subjectId,
          score: result.score, // null = datos insuficientes (se guarda igualmente con confidence)
          confidence: result.confidence,
          sampleN: result.sampleN,
          components: {
            ...result.components,
            insufficient: result.insufficient,
            reviewFlags: result.reviewFlags,
          },
          reviewFlag,
        });
      }
      return result;
    }),

  // Cola shadow: últimos snapshots con bandería — supervisión del poder predictivo
  rabbitterTrustShadowQueue: godAdminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.restaurantDb
      .select({
        subjectId: rabbitterScoreShadow.subjectId,
        score: rabbitterScoreShadow.score,
        confidence: rabbitterScoreShadow.confidence,
        sampleN: rabbitterScoreShadow.sampleN,
        reviewFlag: rabbitterScoreShadow.reviewFlag,
        computedAt: rabbitterScoreShadow.computedAt,
      })
      .from(rabbitterScoreShadow)
      .orderBy(desc(rabbitterScoreShadow.reviewFlag), desc(rabbitterScoreShadow.computedAt))
      .limit(20);

    const names = rows.length
      ? await ctx.coreDb
          .select({ id: users.id, username: users.username })
          .from(users)
          .where(inArray(users.id, rows.map((r) => r.subjectId)))
      : [];
    const nameMap = new Map(names.map((u) => [u.id, u.username]));
    return rows.map((r) => ({ ...r, username: nameMap.get(r.subjectId) ?? null }));
  }),

  // ── GROWTH ALLOCATION (F3, SHADOW code only — NUNCA operativo) ────────────
  // Puntúa campañas activas (servicio F1 + eficiencia + momentum) y propone
  // acciones al God Admin con reasons explicables. Jamás mueve presupuesto:
  // Bx2 de Bunzy o el propio God deciden con aprobación humana (D-6).
  getGrowthAllocationShadow: godAdminProcedure
    .input(z.object({ limit: z.number().int().min(1).max(50).default(12) }))
    .query(async ({ ctx, input }) => {
      const campaigns = await ctx.coreDb
        .select({
          id: affiliateCampaigns.id,
          businessId: affiliateCampaigns.businessId,
          title: affiliateCampaigns.title,
          campaignType: affiliateCampaigns.campaignType,
          rewardPercentage: affiliateCampaigns.rewardPercentage,
          budgetBunz: affiliateCampaigns.budgetBunz,
          budgetSpent: affiliateCampaigns.budgetSpent,
          redemptionCount: affiliateCampaigns.redemptionCount,
          status: affiliateCampaigns.status,
          startsAt: affiliateCampaigns.startsAt,
          expiresAt: affiliateCampaigns.expiresAt,
        })
        .from(affiliateCampaigns)
        .where(inArray(affiliateCampaigns.status, ["ACTIVE", "PAUSED", "EXHAUSTED"]))
        .orderBy(desc(affiliateCampaigns.startsAt))
        .limit(input.limit);

      const results = [];
      for (const c of campaigns) {
        // Merchant Service Score (F1, bayesiano): ratings de las sucursales del negocio
        const ratingsRes: any = await ctx.restaurantDb.execute(sql`
          SELECT r.stars, r."createdAt"
          FROM "order_ratings" r
          JOIN "branches" b ON b.id = r."branchId"
          JOIN "restaurants" t ON t.id = b."restaurantId"
          WHERE t."businessId" = ${c.businessId}
            AND r."isEligible" = true
            AND r."moderationStatus" <> 'PENDING_REVIEW'`);
        const serviceRows = sqlRows(ratingsRes).map((r) => ({ stars: Number(r.stars), createdAt: new Date(String(r.createdAt)) }));
        const shadow = computeShadowScore(serviceRows as Array<{ stars: number; createdAt: Date | null }>);

        // Momentum: redenciones 30d del campaignId (campañas viven en CORE DB)
        const redemRes: any = await ctx.coreDb.execute(sql`
          SELECT COUNT(*)::int AS n, COALESCE(SUM("fiatSpent"), 0) AS fiat, COUNT(DISTINCT "userId")::int AS users
          FROM "campaignRedemptions"
          WHERE "campaignId" = ${c.id} AND "redeemedAt" >= now() - interval '30 days'`);
        const redemRow = sqlRows(redemRes)[0] ?? { n: 0, fiat: 0, users: 0 };

        const budgetBunz = Number(c.budgetBunz || 0);
        const budgetSpent = Number(c.budgetSpent || 0);
        const budgetRemainingBunz = budgetBunz - budgetSpent;
        const utilization = budgetBunz > 0 ? Math.min(1, budgetSpent / budgetBunz) : 0;
        const campaignAgeDays = c.startsAt
          ? Math.max(0, (Date.now() - new Date(c.startsAt).getTime()) / 86_400_000)
          : 0;

        const alloc = computeAllocationShadow({
          merchantShadowScore: shadow.sampleN > 0 ? shadow.score : null,
          serviceSampleN: shadow.sampleN,
          utilization,
          redemptions30d: Number(redemRow.n ?? 0),
          budgetRemainingBunz,
          campaignAgeDays: Number(campaignAgeDays.toFixed(1)),
        });

        results.push({
          campaignId: c.id,
          businessId: c.businessId,
          title: c.title,
          campaignType: c.campaignType,
          rewardPercentage: c.rewardPercentage,
          status: c.status,
          budgetBunz,
          budgetSpent,
          budgetRemainingBunz,
          utilization: Math.round(utilization * 1000) / 1000,
          redemptions30d: Number(redemRow.n ?? 0),
          redemptionUsers30d: Number(redemRow.users ?? 0),
          fiat30d: Number(redemRow.fiat ?? 0),
          merchantShadow: { score: shadow.score, sampleN: shadow.sampleN },
          alloc: {
            score: alloc.score,
            confidence: alloc.confidence,
            recommendation: alloc.recommendation,
            reasons: alloc.reasons,
            insufficient: alloc.insufficient,
            method: alloc.method,
          },
        });
      }

      results.sort((a, b) => (b.alloc.score ?? -1) - (a.alloc.score ?? -1));
      const nBoost = results.filter((r) => r.alloc.recommendation === "BOOST").length;
      const nRefill = results.filter((r) => r.alloc.recommendation === "REFILL_REQUEST").length;
      const nPause = results.filter((r) => r.alloc.recommendation === "PAUSE_CANDIDATE").length;
      const nNurture = results.filter((r) => r.alloc.recommendation === "NURTURE_SERVICE").length;

      return {
        method: "growth_alloc_shadow_v1",
        boxShadowLive: results.some((r) => r.merchantShadow.sampleN > 0),
        summary: { campaigns: results.length, boost: nBoost, refill: nRefill, pause: nPause, nurture: nNurture },
        campaigns: results,
      };
    }),

  // ── NEGOCIO / VC: crecimiento, GMV, retención, campañas (upsell) ──
  getGrowthMetrics: godAdminProcedure
    .input(z.object({ months: z.number().int().min(3).max(24).default(12) }))
    .query(async ({ ctx, input }) => {
      // GMV de órdenes completadas por mes
      const gmvByMonth = await ctx.restaurantDb
        .select({
          month: sql<string>`to_char(date_trunc('month', ${orders.createdAt}), 'Mon YYYY')`,
          gmv: sql<number>`COALESCE(SUM(${orders.total}), 0)`,
          orderCount: sql<number>`COUNT(*)`,
        })
        .from(orders)
        .where(and(inArray(orders.status, ["COMPLETED", "PAID"]), gte(orders.createdAt, sql`NOW() - (INTERVAL '1 month' * ${input.months})`)))
        .groupBy(sql`date_trunc('month', ${orders.createdAt})`)
        .orderBy(sql`date_trunc('month', ${orders.createdAt})`);

      // Nuevos usuarios por mes (coreDb)
      const newUsersByMonth = await ctx.coreDb
        .select({
          month: sql<string>`to_char(date_trunc('month', ${users.createdAt}), 'Mon YYYY')`,
          count: sql<number>`COUNT(*)`,
        })
        .from(users)
        .where(gte(users.createdAt, sql`NOW() - (INTERVAL '1 month' * ${input.months})`))
        .groupBy(sql`date_trunc('month', ${users.createdAt})`)
        .orderBy(sql`date_trunc('month', ${users.createdAt})`);

      // MAU aproximado: usuarios con actividad en ledger en el mes
      const mauByMonth = await ctx.restaurantDb
        .select({
          month: sql<string>`to_char(date_trunc('month', ${ledgerEntries.createdAt}), 'Mon YYYY')`,
          activeUsers: sql<number>`COUNT(DISTINCT ${ledgerEntries.payeeSubjectId})`,
        })
        .from(ledgerEntries)
        .where(and(eq(ledgerEntries.type, "EARN"), gte(ledgerEntries.createdAt, sql`NOW() - (INTERVAL '1 month' * ${input.months})`)))
        .groupBy(sql`date_trunc('month', ${ledgerEntries.createdAt})`)
        .orderBy(sql`date_trunc('month', ${ledgerEntries.createdAt})`);

      // Top comercios por GMV (upsell: mayor GMV sin campaña = pitch de campaña)
      const topBusinesses = (await ctx.restaurantDb.execute(sql`
        SELECT r.name AS restaurant, COUNT(o.id) AS orders, COALESCE(SUM(o.total), 0) AS gmv
        FROM "orders" o
        JOIN "branches" b ON b.id = o."branchId"
        JOIN "restaurants" r ON r.id = b."restaurantId"
        WHERE o.status IN ('COMPLETED', 'PAID')
          AND o."createdAt" >= NOW() - (INTERVAL '1 day' * 90)
        GROUP BY r.name
        ORDER BY gmv DESC
        LIMIT 10`).then((x: unknown) => ((x as { rows?: unknown[] }).rows ?? x))) as Array<{ restaurant: string; orders: number; gmv: number }>;

      // Campañas: ROI y señales de upsell
      const campaignRows = await ctx.coreDb
        .select({
          id: affiliateCampaigns.id,
          businessId: affiliateCampaigns.businessId,
          type: affiliateCampaigns.campaignType,
          status: affiliateCampaigns.status,
          rewardPercentage: affiliateCampaigns.rewardPercentage,
          budget: affiliateCampaigns.budgetBunz,
          spent: affiliateCampaigns.budgetSpent,
          redemptions: affiliateCampaigns.redemptionCount,
          fiatSpent: sql<number>`COALESCE((SELECT SUM(${campaignRedemptions.fiatSpent}) FROM ${campaignRedemptions} WHERE ${campaignRedemptions.campaignId} = ${affiliateCampaigns.id}), 0)`,
        })
        .from(affiliateCampaigns)
        .orderBy(desc(affiliateCampaigns.createdAt))
        .limit(30);

      const campaigns = campaignRows.map((c) => ({
        ...c,
        budget: Number(c.budget),
        spent: Number(c.spent),
        utilization: c.budget > 0 ? Math.round((Number(c.spent) / Number(c.budget)) * 100) : 0,
        fiatSpent: Number(c.fiatSpent || 0),
        // Señales de venta:
        upsell:
          c.status === "ACTIVE" && c.budget > 0 && (Number(c.spent) / Number(c.budget)) >= 0.8
            ? "BUDGET_AGOTANDOSE" // su campaña funciona: vender presupuesto mayor
            : !["CANCELLED", "EXPIRED"].includes(c.status) && c.redemptions === 0
            ? "SIN_REDENCIONES" // no funciona: vender optimización de campaña
            : null,
      }));

      // Liabilidad de Bunz: minteados vs quemados (solo economía real)
      const [liability] = await ctx.restaurantDb
        .select({
          minted: sql<number>`COALESCE(SUM("amountUnits") FILTER (WHERE type IN ('EARN','MINT')), 0)`,
          spentBunz: sql<number>`COALESCE(SUM("amountUnits") FILTER (WHERE type = 'SPEND'), 0)`,
        })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.sandbox, false));

      return {
        gmvByMonth: gmvByMonth.map((r) => ({ month: r.month, gmv: Number(r.gmv), orders: Number(r.orderCount) })),
        newUsersByMonth: newUsersByMonth.map((r) => ({ month: r.month, count: Number(r.count) })),
        mauByMonth: mauByMonth.map((r) => ({ month: r.month, activeUsers: Number(r.activeUsers) })),
        topBusinesses: topBusinesses.map((r) => ({ restaurant: r.restaurant, orders: Number(r.orders), gmv: Number(r.gmv) })),
        campaigns,
        bunzLiability: {
          minted: Number(liability?.minted || 0),
          spent: Number(liability?.spentBunz || 0),
          outstanding: Number(liability?.minted || 0) - Number(liability?.spentBunz || 0),
        },
      };
    }),

  // ── Economía: reconciliación cached balance vs ledger inmutable ──
  getLedgerReconciliation: godAdminProcedure
    .input(z.object({ discrepanciesOnly: z.boolean().default(false), limit: z.number().min(10).max(1000).default(200) }))
    .query(async ({ ctx, input }) => {
      const allUsers = await ctx.coreDb
        .select({
          id: users.id,
          username: users.username,
          firstName: users.firstName,
          totalBunzEarned: users.totalBunzEarned,
          totalBunzSpent: users.totalBunzSpent,
        })
        .from(users)
        .limit(input.limit);

      const ledgerCredits = await ctx.coreDb
        .select({ subjectId: ledgerEntries.payeeSubjectId, total: sql<number>`COALESCE(SUM("amountUnits"), 0)` })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.sandbox, false))
        .groupBy(ledgerEntries.payeeSubjectId);
      const ledgerDebits = await ctx.coreDb
        .select({ subjectId: ledgerEntries.payerSubjectId, total: sql<number>`COALESCE(SUM("amountUnits"), 0)` })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.sandbox, false))
        .groupBy(ledgerEntries.payerSubjectId);

      const creditMap = new Map(ledgerCredits.map((r) => [r.subjectId, Number(r.total)]));
      const debitMap = new Map(ledgerDebits.map((r) => [r.subjectId, Number(r.total)]));

      const reports: {
        userId: string; username: string; cachedBalance: number; ledgerNet: number; discrepancy: number; isBalanced: boolean;
      }[] = [];
      let totalCached = 0, totalLedger = 0, discrepant = 0;

      for (const u of allUsers) {
        const cachedBalance = (u.totalBunzEarned || 0) - (u.totalBunzSpent || 0);
        const ledgerNet = (creditMap.get(`usr_${u.id}`) || 0) - (debitMap.get(`usr_${u.id}`) || 0);
        const diff = cachedBalance - ledgerNet;
        const isBalanced = diff === 0;
        if (!isBalanced) discrepant += 1;
        totalCached += cachedBalance;
        totalLedger += ledgerNet;
        if (!input.discrepanciesOnly || !isBalanced) {
          reports.push({
            userId: u.id,
            username: u.username || u.firstName || "Sin nombre",
            cachedBalance,
            ledgerNet,
            discrepancy: diff,
            isBalanced,
          });
        }
      }

      return {
        timestamp: new Date().toISOString(),
        totalUsersChecked: allUsers.length,
        balancedUsers: allUsers.length - discrepant,
        discrepantUsers: discrepant,
        totalCachedCirculation: totalCached,
        totalLedgerCirculation: totalLedger,
        systemDifference: totalCached - totalLedger,
        status: discrepant === 0 ? ("HEALTHY" as const) : ("DEVIATION_DETECTED" as const),
        details: reports.slice(0, input.discrepanciesOnly ? reports.length : 50),
      };
    }),

  // ── Scaling: umbrales de infraestructura (port móvil) ──
  getScalingStatus: godAdminProcedure.query(async ({ ctx }) => {
    const THRESHOLDS = {
      users: { max: 5000, label: "Usuarios Registrados", icon: "👤" },
      businesses: { max: 100, label: "Negocios Activos", icon: "🏪" },
      monthlyTxns: { max: 50000, label: "Transacciones/Mes", icon: "💳" },
      monthlyOrders: { max: 25000, label: "Órdenes POS/Mes", icon: "📋" },
      dbSize: { max: 2048, label: "Base de Datos (MB)", icon: "🗄️" },
    };

    const [userCount] = await ctx.coreDb.select({ count: sql<number>`COUNT(*)` }).from(users);
    const [bizCount] = await ctx.coreDb.select({ count: sql<number>`COUNT(*)` }).from(ownedBusinesses);
    const [txnCount] = await ctx.coreDb
      .select({ count: sql<number>`COUNT(*)` })
      .from(transactions)
      .where(gte(transactions.createdAt, sql`NOW() - INTERVAL '30 days'`));
    const dbSizeRows = await ctx.coreDb.execute(
      sql`SELECT pg_database_size(current_database())::int / (1024 * 1024) as size_mb`
    );
    const [orderCount] = await ctx.restaurantDb
      .select({ count: sql<number>`COUNT(*)` })
      .from(orders)
      .where(gte(orders.createdAt, sql`NOW() - INTERVAL '30 days'`));

    const dbSizeRow = sqlRows(dbSizeRows)[0] as { size_mb?: number } | undefined;
    const dbSizeMb = Number(dbSizeRow?.size_mb ?? 0);
    const metrics = [
      { key: "users", ...THRESHOLDS.users, value: Number(userCount?.count || 0), pct: Math.min(100, (Number(userCount?.count || 0) / THRESHOLDS.users.max) * 100) },
      { key: "businesses", ...THRESHOLDS.businesses, value: Number(bizCount?.count || 0), pct: Math.min(100, (Number(bizCount?.count || 0) / THRESHOLDS.businesses.max) * 100) },
      { key: "monthlyTxns", ...THRESHOLDS.monthlyTxns, value: Number(txnCount?.count || 0), pct: Math.min(100, (Number(txnCount?.count || 0) / THRESHOLDS.monthlyTxns.max) * 100) },
      { key: "monthlyOrders", ...THRESHOLDS.monthlyOrders, value: Number(orderCount?.count || 0), pct: Math.min(100, (Number(orderCount?.count || 0) / THRESHOLDS.monthlyOrders.max) * 100) },
      { key: "dbSize", ...THRESHOLDS.dbSize, value: dbSizeMb, pct: Math.min(100, (dbSizeMb / THRESHOLDS.dbSize.max) * 100) },
    ];
    return { metrics, over80: metrics.filter((m) => m.pct >= 80).map((m) => m.label) };
  }),

  // ── Gamificación: trucos del sombrero + niveles ──
  /**
   * Contabilidad de lealtad y deseos (GOD, solo lectura).
   * MRR de membresías, bono de lealtad otorgado, pozo autorizado y vales de
   * regalo por estado (con comisión estimada del 8 %).
   */
  getLoyaltyAccounting: godAdminProcedure.query(async ({ ctx }) => {
    const since30 = new Date(Date.now() - 30 * 86_400_000);

    const subs = await ctx.coreDb
      .select({
        sub: membershipSubscriptions,
        version: membershipPlanVersions,
      })
      .from(membershipSubscriptions)
      .leftJoin(membershipPlanVersions, eq(membershipPlanVersions.id, membershipSubscriptions.planVersionId));

    const active = subs.filter((r) => r.sub.status === "ACTIVE");
    const monthsOf = (interval?: string | null) =>
      interval === "QUARTERLY" ? 3 : interval === "SEMIANNUAL" ? 6 : interval === "ANNUAL" || interval === "YEARLY" ? 12 : 1;

    let mrr = 0;
    let poolTotal = 0;
    for (const r of active) {
      const price = Number(r.version?.priceFiat ?? 0);
      if (price <= 0) continue;
      const months = monthsOf(r.version?.billingInterval);
      mrr += price / months;
      poolTotal += Math.floor((price * 0.92 * 0.1) / months);
    }

    const [bonusRow] = await ctx.coreDb
      .select({ total: sql<number>`COALESCE(SUM((${ledgerEntries.metadata}->>'loyaltyBonus')::numeric), 0)` })
      .from(ledgerEntries)
      .where(gte(ledgerEntries.createdAt, since30));

    const voucherRows = await ctx.coreDb
      .select({
        status: wishlistGifts.status,
        count: sql<number>`count(*)::int`,
        amount: sql<number>`COALESCE(SUM(${wishlistGifts.amount}), 0)`,
      })
      .from(wishlistGifts)
      .groupBy(wishlistGifts.status);

    const [wishRow] = await ctx.coreDb
      .select({ active: sql<number>`count(*)::int` })
      .from(wishlistItems)
      .where(eq(wishlistItems.status, "ACTIVE"));

    const vouchers = Object.fromEntries(
      voucherRows.map((v) => [v.status, { count: Number(v.count), amount: Math.round(Number(v.amount)) }]),
    ) as Record<string, { count: number; amount: number }>;

    const paid = vouchers.PAID ?? { count: 0, amount: 0 };
    const redeemed = vouchers.REDEEMED ?? { count: 0, amount: 0 };
    const refunded = vouchers.REFUNDED ?? { count: 0, amount: 0 };

    return {
      memberships: {
        active: active.length,
        issued: subs.length,
        mrr: Math.round(mrr * 100) / 100,
      },
      loyalty: {
        bonusLast30d: Math.round(Number(bonusRow?.total ?? 0)),
        poolMonthly: poolTotal,
      },
      wishlist: {
        activeWishes: Number(wishRow?.active ?? 0),
        vouchers,
        platformFeesRedeemed: Math.round(redeemed.amount * 0.08),
        pendingVolume: paid.amount,
        refundedVolume: refunded.amount,
      },
    };
  }),

  getGamification: godAdminProcedure.query(async ({ ctx }) => {
    const allLevels = await ctx.coreDb.select().from(levels).orderBy(levels.requiredHops);
    const allTricks = await ctx.coreDb.select().from(hatTricks).orderBy(desc(hatTricks.createdAt));
    const allAchievements = await ctx.coreDb.select().from(achievements);
    return { levels: allLevels, tricks: allTricks, achievements: allAchievements };
  }),

  /** GOD: logros globales (crear / editar / borrar). */
  createAchievement: godAdminProcedure
    .input(z.object({
      name: z.string().min(2).max(60),
      description: z.string().min(2).max(200),
      iconUrl: z.string().min(1).max(300),
      conditionType: z.string().min(2).max(40),
      conditionTarget: z.number().int().min(1).max(1000000),
    }))
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.coreDb.insert(achievements).values(input).returning();
      return row;
    }),

  updateAchievement: godAdminProcedure
    .input(z.object({
      id: z.string(),
      name: z.string().min(2).max(60).optional(),
      description: z.string().min(2).max(200).optional(),
      iconUrl: z.string().min(1).max(300).optional(),
      conditionType: z.string().min(2).max(40).optional(),
      conditionTarget: z.number().int().min(1).max(1000000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...patch } = input;
      await ctx.coreDb.update(achievements).set(patch).where(eq(achievements.id, id));
      return { success: true };
    }),

  deleteAchievement: godAdminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.coreDb.delete(achievements).where(eq(achievements.id, input.id));
      return { success: true };
    }),

  /** GOD: editar y borrar misiones globales (hatTricks). */
  updateHatTrick: godAdminProcedure
    .input(z.object({
      id: z.string(),
      title: z.string().min(2).max(80).optional(),
      description: z.string().min(2).max(200).optional(),
      rewardHops: z.number().int().min(0).max(100000).optional(),
      rewardBunz: z.number().int().min(0).max(100000).optional(),
      conditionTarget: z.number().int().min(1).max(1000000).optional(),
      isActive: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...patch } = input;
      await ctx.coreDb.update(hatTricks).set(patch).where(eq(hatTricks.id, id));
      return { success: true };
    }),

  deleteHatTrick: godAdminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.coreDb.delete(hatTricks).where(eq(hatTricks.id, input.id));
      return { success: true };
    }),

  /**
   * ── Flags de producto (systemSettings) ──
   * Toggles globales que el móvil lee por /api/settings. `vibe_passport_enabled`
   * oculta el Vibe Passport hasta que el founder tenga masa crítica de aliados.
   */
  getAppFlags: godAdminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.coreDb.select().from(systemSettings);
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      vibe_passport_enabled: map.get("vibe_passport_enabled") === "true",
    };
  }),

  setAppFlag: godAdminProcedure
    .input(z.object({
      key: z.enum(["vibe_passport_enabled"]),
      enabled: z.boolean(),
    }))
    .mutation(async ({ ctx, input }) => {
      const value = input.enabled ? "true" : "false";
      await ctx.coreDb
        .insert(systemSettings)
        .values({ key: input.key, value })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value, updatedAt: new Date() },
        });
      return { success: true, key: input.key, enabled: input.enabled };
    }),

  /**
   * ── Fondo La Madriguera · pagos de referido ─────────────────────────────
   * El pago desde el fondo está apagado por defecto. Solo God lo enciende
   * desde la UI con doble confirmación e identidad; mientras esté apagado, los
   * referidos siguen pagando por el camino legado (50 Bunz sys_referrals).
   */
  getGrowthFundReferralStatus: godAdminProcedure.query(async ({ ctx }) => {
    const [row] = await ctx.coreDb
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, "growth_fund_referral_payouts_enabled"))
      .limit(1);

    const [pending] = await ctx.coreDb
      .select({
        count: sql<number>`count(*)::int`,
        amount: sql<number>`coalesce(sum("rewardAmount"), 0)::int`,
      })
      .from(referrals)
      .where(eq(referrals.status, "PENDING"));

    const balance = await getFundBalance(ctx.restaurantDb);

    return {
      enabled: row?.value === "1",
      updatedAt: row?.updatedAt ?? null,
      fundBalance: balance.balance,
      fundHealthy: balance.healthy,
      pendingCount: Number(pending?.count ?? 0),
      pendingAmount: Number(pending?.amount ?? 0),
      referralAmount: 50,
    };
  }),

  setGrowthFundReferralPayouts: godAdminProcedure
    .input(
      z.object({
        enabled: z.boolean(),
        identityEmail: z.string().email(),
        confirmation: z.string().min(1),
        reason: z.string().trim().min(10).max(300),
        /** Mismo interruptor: al activar, fondear co-op + match en la misma acción. */
        fundCoopMatch: z.boolean().optional(),
        pct: z.number().min(0.01).max(0.5).optional(),
        matchRequested: z.number().min(0).max(1_000_000).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const expected = input.enabled ? "ACTIVAR REFERIDOS" : "DESACTIVAR REFERIDOS";
      if (input.confirmation.trim().toUpperCase() !== expected) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `La confirmación debe ser exactamente: ${expected}`,
        });
      }

      let email = (ctx.user?.email ?? "").trim().toLowerCase();
      if (!email && ctx.userId) {
        const [row] = await ctx.coreDb
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, ctx.userId))
          .limit(1);
        email = (row?.email ?? "").trim().toLowerCase();
      }
      if (!email || input.identityEmail.trim().toLowerCase() !== email) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "El correo de identidad no coincide con la sesión God.",
        });
      }

      const value = input.enabled ? "1" : "0";
      await ctx.coreDb
        .insert(systemSettings)
        .values({ key: "growth_fund_referral_payouts_enabled", value })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value, updatedAt: new Date() },
        });

      // Un solo interruptor: si se activa con fondeo, se ejecuta en la misma
      // acción y con la misma confirmación de identidad (no hay dos controles).
      // El fondeo es best-effort: si falla, la activación queda hecha y se
      // reporta el error para reintentar desde "Fondear ahora".
      let funding: Awaited<ReturnType<typeof runCoopMatchFunding>> | null = null;
      let fundingError: string | null = null;
      if (input.enabled && input.fundCoopMatch) {
        try {
          funding = await runCoopMatchFunding(ctx, {
            pct: input.pct,
            matchRequested: input.matchRequested ?? null,
          });
        } catch (err) {
          fundingError = err instanceof Error ? err.message : String(err);
          console.error("[GROWTH_FUND] fondeo falló al activar:", fundingError);
        }
      }

      logAudit({
        userId: ctx.userId ?? null,
        action: input.enabled
          ? "GROWTH_FUND_REFERRAL_PAYOUTS_ENABLED"
          : "GROWTH_FUND_REFERRAL_PAYOUTS_DISABLED",
        resource: "systemSettings",
        resourceId: "growth_fund_referral_payouts_enabled",
        details: {
          enabled: input.enabled,
          reason: input.reason,
          identityEmail: input.identityEmail,
          funded: Boolean(funding),
          fundingError,
          coopTotal: funding?.coopTotal ?? 0,
          matchTotal: funding?.matchTotal ?? 0,
          skipped: funding?.skipped ?? null,
        },
      });

      if (funding) {
        logAudit({
          userId: ctx.userId ?? null,
          action: "GROWTH_FUND_COOP_MATCH_FUNDED",
          resource: "ledger_entries",
          resourceId: `coop-match:${funding.periodStart.toISOString()}`,
          details: {
            reason: input.reason,
            identityEmail: input.identityEmail,
            pct: input.pct ?? 0.1,
            skipped: funding.skipped,
            coopTotal: funding.coopTotal,
            matchTotal: funding.matchTotal,
            balanceBefore: funding.balanceBefore,
            balanceAfter: funding.balanceAfter,
            coop: funding.coop,
            match: funding.match,
          },
        });
      }

      return { success: true, enabled: input.enabled, funding, fundingError };
    }),

  /**
   * ── Fondeo co-op + match · preview ───────────────────────────────────────
   * Mismo interruptor que los referidos: una sola activación enciende la
   * economía del fondo (pago de referidos + fondeo co-op + match). Aquí solo
   * se lee: cuánto aportaría cada afiliado activo y cuánto match hay.
   */
  getGrowthFundFundingPreview: godAdminProcedure.query(async ({ ctx }) => {
    const [toggle] = await ctx.coreDb
      .select({ value: systemSettings.value, updatedAt: systemSettings.updatedAt })
      .from(systemSettings)
      .where(eq(systemSettings.key, "growth_fund_referral_payouts_enabled"))
      .limit(1);

    const enabled = toggle?.value === "1";
    const period = monthPeriod();

    const accounts = await ctx.coreDb
      .select({
        businessId: merchantCapacityAccounts.affiliateId,
        name: ownedBusinesses.name,
        status: merchantCapacityAccounts.status,
        promoAuthorized: merchantCapacityAccounts.promoAuthorized,
        sandbox: merchantCapacityAccounts.sandbox,
      })
      .from(merchantCapacityAccounts)
      .leftJoin(ownedBusinesses, eq(ownedBusinesses.id, merchantCapacityAccounts.affiliateId));

    const fundedRows = sqlRows(
      await ctx.coreDb.execute(sql`
        SELECT "source", "subjectId", COALESCE(SUM("amount"), 0)::int AS "amount"
          FROM "fund_contributions"
         WHERE "periodStart" = ${period.start.toISOString()}::timestamp
         GROUP BY "source", "subjectId"
      `),
    ) as Array<{ source: string; subjectId: string; amount: number }>;

    const coopDone = new Map(
      fundedRows.filter((r) => r.source === "coop").map((r) => [r.subjectId, Number(r.amount)]),
    );
    const matchDone = fundedRows
      .filter((r) => r.source === "match")
      .reduce((acc, r) => acc + Number(r.amount), 0);

    const coop = accounts.map((account) => {
      const amount = coopAmount(Number(account.promoAuthorized ?? 0), 0.1);
      const done = coopDone.get(`biz_${account.businessId}`) ?? 0;
      return {
        businessId: account.businessId,
        name: account.name ?? account.businessId,
        status: account.status,
        promoAuthorized: Number(account.promoAuthorized ?? 0),
        pct: 0.1,
        amount,
        alreadyFunded: done,
        available: account.status === "ACTIVE" && !account.sandbox && amount > 0 && done === 0,
      };
    });

    const match = await getMatchPreview(ctx.coreDb, "madriguera", period.start);

    const [pending] = await ctx.coreDb
      .select({ amount: sql<number>`coalesce(sum("rewardAmount"), 0)::int` })
      .from(referrals)
      .where(eq(referrals.status, "PENDING"));

    const balance = await getFundBalance(ctx.restaurantDb);
    const pendingAmount = Number(pending?.amount ?? 0);
    // Objetivo mínimo: cubrir los referidos pendientes; si no hay, un bono.
    const target = Math.max(pendingAmount, 50);

    return {
      enabled,
      periodStart: period.start,
      periodEnd: period.end,
      fundBalance: balance.balance,
      fundHealthy: balance.healthy,
      target,
      deficit: Math.max(0, target - balance.balance),
      coop,
      coopTotal: coop.filter((c) => c.available).reduce((acc, c) => acc + c.amount, 0),
      match: { ...match, alreadyFunded: matchDone },
      matchTotal: match.available ? match.amount : 0,
    };
  }),

  /**
   * ── Fondeo co-op + match · ejecución ─────────────────────────────────────
   * MINT `biz_ → sys_growth_fund` (co-op) y `sys_treasury → sys_growth_fund`
   * (match). Solo con el interruptor de la economía del fondo encendido y con
   * identidad God. Idempotente por periodo: repetir no duplica aportes.
   */
  fundGrowthCoopMatch: godAdminProcedure
    .input(
      z.object({
        identityEmail: z.string().email(),
        confirmation: z.string().min(1),
        reason: z.string().trim().min(10).max(300),
        pct: z.number().min(0.01).max(0.5).optional(),
        matchRequested: z.number().min(0).max(1_000_000).nullable().optional(),
        businessIds: z.array(z.string().min(1)).max(50).optional(),
        force: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.confirmation.trim().toUpperCase() !== "FONDAR COOP Y MATCH") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "La confirmación debe ser exactamente: FONDAR COOP Y MATCH",
        });
      }

      let email = (ctx.user?.email ?? "").trim().toLowerCase();
      if (!email && ctx.userId) {
        const [row] = await ctx.coreDb
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, ctx.userId))
          .limit(1);
        email = (row?.email ?? "").trim().toLowerCase();
      }
      if (!email || input.identityEmail.trim().toLowerCase() !== email) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "El correo de identidad no coincide con la sesión God.",
        });
      }

      const [toggle] = await ctx.coreDb
        .select({ value: systemSettings.value })
        .from(systemSettings)
        .where(eq(systemSettings.key, "growth_fund_referral_payouts_enabled"))
        .limit(1);

      if (toggle?.value !== "1") {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Activa primero la economía del fondo (referidos + co-op + match). El fondeo no corre con el interruptor apagado.",
        });
      }

      const pct = input.pct ?? 0.1;
      const funding = await runCoopMatchFunding(ctx, {
        pct,
        matchRequested: input.matchRequested ?? null,
        businessIds: input.businessIds,
        force: input.force,
      });

      logAudit({
        userId: ctx.userId ?? null,
        action: "GROWTH_FUND_COOP_MATCH_FUNDED",
        resource: "ledger_entries",
        resourceId: `coop-match:${funding.periodStart.toISOString()}`,
        details: {
          reason: input.reason,
          identityEmail: input.identityEmail,
          pct,
          matchRequested: input.matchRequested ?? null,
          skipped: funding.skipped,
          coopTotal: funding.coopTotal,
          matchTotal: funding.matchTotal,
          balanceBefore: funding.balanceBefore,
          balanceAfter: funding.balanceAfter,
          coop: funding.coop,
          match: funding.match,
        },
      });

      return { success: true, ...funding };
    }),

  createHatTrick: godAdminProcedure
    .input(
      z.object({
        title: z.string().min(2).max(80),
        description: z.string().min(2).max(300),
        rewardHops: z.number().min(0).max(10000),
        rewardBunz: z.number().min(0).max(10000),
        conditionType: z.enum(["TOTAL_VISITS", "TOTAL_SPENT", "TOTAL_BUNZ"]).default("TOTAL_VISITS"),
        conditionTarget: z.number().min(1).max(100000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [trick] = await ctx.coreDb
        .insert(hatTricks)
        .values({
          id: crypto.randomUUID(),
          title: input.title,
          description: input.description,
          rewardHops: input.rewardHops,
          rewardBunz: input.rewardBunz,
          conditionType: input.conditionType,
          conditionTarget: input.conditionTarget,
          isActive: true,
        })
        .returning();
      return { success: true, trick };
    }),

  updateLevel: godAdminProcedure
    .input(
      z.object({
        id: z.string(),
        bunzMultiplier: z.number().min(0.1).max(100),
        requiredHops: z.number().min(0).max(1000000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await ctx.coreDb
        .update(levels)
        .set({ bunzMultiplier: input.bunzMultiplier, requiredHops: input.requiredHops })
        .where(eq(levels.id, input.id));
      return { success: true };
    }),

  // ── Validación económica (READ-ONLY) ───────────────────────────────────────
  // Lee snapshots generados por scripts/validation-snapshot.mjs.
  // No escribe, no consulta la DB, no calcula economía. Flag apagado = vacío.
  getValidationSnapshots: godAdminProcedure.query(async () => {
    if (!isValidationPanelEnabled()) {
      return { enabled: false, dir: null, snapshots: [], ignored: [] };
    }
    const dir = validationDir();
    const { snapshots, ignored } = listSnapshots(dir);
    return { enabled: true, dir, snapshots, ignored };
  }),

  // ── OT-2 · Obligaciones (lectura) ──────────────────────────────────────────
  // No calcula ni escribe: lista la deuda devengada para operación.
  listBunzObligations: godAdminProcedure
    .input(
      z
        .object({
          state: z
            .enum(["OPEN", "DISPUTED", "RESOLVED_PAYABLE", "PARTIALLY_PAID", "PAID", "RESOLVED_NOT_PAYABLE"])
            .optional(),
          limit: z.number().int().min(1).max(200).default(50),
          offset: z.number().int().min(0).default(0),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const limit = input?.limit ?? 50;
      const offset = input?.offset ?? 0;
      const where = input?.state ? eq(bunzObligations.state, input.state) : undefined;

      const rows = await ctx.restaurantDb
        .select({
          id: bunzObligations.id,
          affiliateId: bunzObligations.affiliateId,
          origin: bunzObligations.origin,
          accruedAt: bunzObligations.accruedAt,
          dueAt: bunzObligations.dueAt,
          amountBunz: bunzObligations.amountBunz,
          state: bunzObligations.state,
          settledBunz: bunzObligations.settledBunz,
          settledAt: bunzObligations.settledAt,
        })
        .from(bunzObligations)
        .where(where)
        .orderBy(desc(bunzObligations.accruedAt))
        .limit(limit)
        .offset(offset);

      const [summary] = await ctx.restaurantDb
        .select({
          open: sql<number>`count(*) filter (where ${bunzObligations.state} = 'OPEN')`,
          disputed: sql<number>`count(*) filter (where ${bunzObligations.state} = 'DISPUTED')`,
          partial: sql<number>`count(*) filter (where ${bunzObligations.state} = 'PARTIALLY_PAID')`,
          settled: sql<number>`count(*) filter (where ${bunzObligations.state} = 'PAID')`,
          outstanding: sql<number>`coalesce(sum(${bunzObligations.amountBunz} - ${bunzObligations.settledBunz}) filter (where ${bunzObligations.state} in ('OPEN','DISPUTED','RESOLVED_PAYABLE','PARTIALLY_PAID')), 0)`,
        })
        .from(bunzObligations);

      return {
        settlementEnabled: settlementCapabilities(),
        rows,
        summary: {
          open: Number(summary?.open) || 0,
          disputed: Number(summary?.disputed) || 0,
          partial: Number(summary?.partial) || 0,
          settled: Number(summary?.settled) || 0,
          outstanding: Number(summary?.outstanding) || 0,
        },
      };
    }),

  /**
   * Liquidación de una obligación. **Apagada por defecto** (`RABBITTY_BUNZ_SETTLE`):
   * mueve Bunz y depende de G3/G4 y de RP-2. Sin el flag, falla con PRECONDITION.
   */
  settleBunzObligation: godAdminProcedure
    .input(
      z.object({
        obligationId: z.string().min(1).max(120),
        /** Bunz a aplicar (requerido en bunz/mixed). */
        bunz: z.number().min(0).max(1_000_000).default(0),
        /** MXN reales a aplicar (requerido en fiat/mixed). */
        fiatMxn: z.number().min(0).max(1_000_000).default(0),
        /** Bunz por MXN. Obligatoria si hay componente fiat; queda en el evento. */
        bunzPerMxn: z.number().positive().max(10_000).optional(),
        instrument: z.enum(["bunz", "fiat", "mixed"]).default("bunz"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const caps = settlementCapabilities();
      const needsBunz = input.instrument === "bunz" || input.instrument === "mixed";
      const needsFiat = input.instrument === "fiat" || input.instrument === "mixed";
      if ((needsBunz && !caps.bunz) || (needsFiat && !caps.fiat)) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Liquidación no autorizada: revisa RABBITTY_BUNZ_SETTLE (Bunz) y RABBITTY_BUNZ_SETTLE_FIAT (fiat).",
        });
      }
      const result = await settleObligation(ctx.restaurantDb, {
        obligationId: input.obligationId,
        bunz: input.bunz,
        fiatMxn: input.fiatMxn,
        bunzPerMxn: input.bunzPerMxn,
        instrument: input.instrument,
        actor: String(ctx.userId ?? "god_admin"),
        tables: {
          obligations: bunzObligations,
          events: bunzObligationEvents,
          ledger: bunzLedgerEntries,
          controls: {
            limits: bunzEconomicLimits,
            orders,
            branches,
            restaurants,
            attempts: bunzRedemptionAttempts,
            controlState: bunzControlState,
          },
        },
      });
      if (!result.ok) {
        throw new TRPCError({ code: "BAD_REQUEST", message: result.errors.join("; ") || "liquidación fallida" });
      }
      return result;
    }),

  /**
   * Ejecuta la captura semanal desde el panel (botón "Ejecutar captura").
   * Solo hace SELECT y escribe un snapshot en el volumen: no mueve economía.
   */
  runValidationCapture: godAdminProcedure.mutation(async () => {
    if (!isValidationPanelEnabled()) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Panel de validación deshabilitado (GOD_VALIDATION_PANEL).",
      });
    }
    const result = await runValidationCapture();
    if (!result.ok) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: result.error ?? "la captura falló",
      });
    }
    return result;
  }),

  /** RP-2B: última conciliación y pausa operativa (lectura). */
  getBunzReconciliation: godAdminProcedure.query(async ({ ctx }) => {
    const [lastRun] = await ctx.restaurantDb
      .select()
      .from(bunzReconciliationRuns)
      .orderBy(desc(bunzReconciliationRuns.startedAt))
      .limit(1);
    const [control] = await ctx.restaurantDb
      .select()
      .from(bunzControlState)
      .where(eq(bunzControlState.id, "global"))
      .limit(1);
    return { lastRun: lastRun ?? null, control: control ?? null };
  }),

  /** Ejecuta la conciliación ahora (no mueve dinero; puede pausar flujos). */
  runBunzReconciliation: godAdminProcedure.mutation(async ({ ctx }) => {
    return runReconciliation(ctx.restaurantDb, {
      tables: {
        ledger: bunzLedgerEntries,
        obligations: bunzObligations,
        orders,
        payments,
        runs: bunzReconciliationRuns,
        controlState: bunzControlState,
        accounts: merchantCapacityAccounts,
      },
    });
  }),

  /** Libera una pausa de conciliación. Solo control, no toca saldos. */
  resetBunzPause: godAdminProcedure
    .input(z.object({ note: z.string().max(300).optional() }).optional())
    .mutation(async ({ ctx, input }) => {
      await ctx.restaurantDb
        .update(bunzControlState)
        .set({
          emissionPaused: false,
          redemptionPaused: false,
          settlementPaused: false,
          reason: input?.note ?? "liberado por God Admin",
          updatedAt: new Date(),
        })
        .where(eq(bunzControlState.id, "global"));
      return { ok: true };
    }),

  /** RP-2B: estado del piloto, kill switches y topes por afiliado (lectura). */
  listBunzControls: godAdminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.restaurantDb
      .select()
      .from(bunzEconomicLimits)
      .orderBy(desc(bunzEconomicLimits.updatedAt));
    return {
      pilotMode: isPilotMode(),
      emissionEnabled: isEmissionEnabled(),
      redemptionEnabled: isRedemptionEnabled(),
      rows,
    };
  }),

  getValidationSnapshot: godAdminProcedure
    .input(z.object({ id: z.string().max(80).optional() }).optional())
    .query(async ({ input }) => {
      if (!isValidationPanelEnabled()) return { enabled: false, snapshot: null };
      const dir = validationDir();
      const fallback = listSnapshots(dir).snapshots[0]?.id;
      const id = input?.id ?? fallback;
      if (!id) return { enabled: true, snapshot: null };
      return { enabled: true, snapshot: readSnapshot(dir, id) };
    }),

  // ── Centro económico · MCCE ──────────────────────────────────────────────
  listCapacityAccounts: godAdminProcedure.query(async ({ ctx }) => {
    const accounts = await ctx.coreDb
      .select({
        affiliateId: merchantCapacityAccounts.affiliateId,
        status: merchantCapacityAccounts.status,
        authorizedTotal: merchantCapacityAccounts.authorizedTotal,
        promoAuthorized: merchantCapacityAccounts.promoAuthorized,
        creditAuthorized: merchantCapacityAccounts.creditAuthorized,
        provisioned: merchantCapacityAccounts.provisioned,
        generated: merchantCapacityAccounts.generated,
        committed: merchantCapacityAccounts.committed,
        available: merchantCapacityAccounts.available,
        creditOutstanding: merchantCapacityAccounts.creditOutstanding,
        sandbox: merchantCapacityAccounts.sandbox,
        notes: merchantCapacityAccounts.notes,
        updatedAt: merchantCapacityAccounts.updatedAt,
        name: ownedBusinesses.name,
        businessSandbox: ownedBusinesses.sandbox,
        bunzBalance: ownedBusinesses.bunzBalance,
        creditLimit: ownedBusinesses.creditLimit,
        creditUsed: ownedBusinesses.creditUsed,
      })
      .from(merchantCapacityAccounts)
      .leftJoin(ownedBusinesses, eq(ownedBusinesses.id, merchantCapacityAccounts.affiliateId))
      .orderBy(desc(merchantCapacityAccounts.updatedAt));

    const events = await ctx.coreDb
      .select()
      .from(merchantCapacityEvents)
      .orderBy(desc(merchantCapacityEvents.createdAt))
      .limit(100);

    return { accounts, events };
  }),

  updateCapacityAccount: godAdminProcedure
    .input(
      z.object({
        affiliateId: z.string(),
        authorizedTotal: z.number().min(0).max(1_000_000),
        promoAuthorized: z.number().min(0).max(1_000_000),
        creditAuthorized: z.number().min(0).max(1_000_000),
        provisioned: z.number().min(0).max(1_000_000),
        status: z.enum(["PROPOSED", "AUTHORIZED", "ACTIVE", "SUSPENDED", "CLOSED"]),
        notes: z.string().max(500).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [account] = await ctx.coreDb
        .select()
        .from(merchantCapacityAccounts)
        .where(eq(merchantCapacityAccounts.affiliateId, input.affiliateId))
        .limit(1);
      if (!account) throw new TRPCError({ code: "NOT_FOUND", message: "Cuenta de capacidad no encontrada" });
      if (Math.abs(input.promoAuthorized + input.creditAuthorized - input.authorizedTotal) > 0.01) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Incentivo + adelanto debe sumar la capacidad autorizada" });
      }
      if (input.provisioned > input.authorizedTotal + 0.01) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Lo provisionado no puede exceder lo autorizado" });
      }
      if (input.provisioned + 0.01 < Number(account.committed)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "No puede quedar por debajo de la capacidad comprometida" });
      }

      const available = Math.max(0, input.provisioned - Number(account.committed));
      await ctx.coreDb
        .update(merchantCapacityAccounts)
        .set({
          status: input.status,
          authorizedTotal: input.authorizedTotal,
          promoAuthorized: input.promoAuthorized,
          creditAuthorized: input.creditAuthorized,
          provisioned: input.provisioned,
          available,
          notes: input.notes ?? account.notes,
          updatedAt: new Date(),
        })
        .where(eq(merchantCapacityAccounts.affiliateId, input.affiliateId));

      await ctx.coreDb
        .update(ownedBusinesses)
        .set({ bunzBalance: input.provisioned, creditLimit: input.authorizedTotal })
        .where(eq(ownedBusinesses.id, input.affiliateId));

      await ctx.coreDb.insert(merchantCapacityEvents).values({
        id: `mce-adjust-${crypto.randomUUID()}`,
        affiliateId: input.affiliateId,
        type: "CAPACITY_ADJUSTED",
        actor: String(ctx.userId ?? "god_admin"),
        amount: input.provisioned - Number(account.provisioned),
        metadata: {
          before: {
            authorizedTotal: account.authorizedTotal,
            provisioned: account.provisioned,
            status: account.status,
          },
          after: {
            authorizedTotal: input.authorizedTotal,
            provisioned: input.provisioned,
            status: input.status,
          },
          note: input.notes ?? null,
        },
      });

      return { ok: true };
    }),

  /** Propuestas de recuperación dinámica: solo lectura + auditoría. */
  listRecoveryProposals: godAdminProcedure
    .input(z.object({ affiliateId: z.string().optional(), limit: z.number().min(1).max(200).default(100) }).optional())
    .query(async ({ ctx, input }) => {
      const limit = input?.limit ?? 100;
      const base = ctx.coreDb
        .select({
          id: merchantRecoveryProposals.id,
          affiliateId: merchantRecoveryProposals.affiliateId,
          businessName: ownedBusinesses.name,
          periodStart: merchantRecoveryProposals.periodStart,
          periodEnd: merchantRecoveryProposals.periodEnd,
          grossGenerated: merchantRecoveryProposals.grossGenerated,
          proposedRate: merchantRecoveryProposals.proposedRate,
          proposedAmount: merchantRecoveryProposals.proposedAmount,
          outstandingBefore: merchantRecoveryProposals.outstandingBefore,
          outstandingAfter: merchantRecoveryProposals.outstandingAfter,
          availableBefore: merchantRecoveryProposals.availableBefore,
          availableAfter: merchantRecoveryProposals.availableAfter,
          coverageBefore: merchantRecoveryProposals.coverageBefore,
          coverageAfter: merchantRecoveryProposals.coverageAfter,
          status: merchantRecoveryProposals.status,
          acceptedBy: merchantRecoveryProposals.acceptedBy,
          acceptedAt: merchantRecoveryProposals.acceptedAt,
          evidence: merchantRecoveryProposals.evidence,
          createdAt: merchantRecoveryProposals.createdAt,
        })
        .from(merchantRecoveryProposals)
        .leftJoin(ownedBusinesses, eq(ownedBusinesses.id, merchantRecoveryProposals.affiliateId));

      const rows = input?.affiliateId
        ? await base
            .where(eq(merchantRecoveryProposals.affiliateId, input.affiliateId))
            .orderBy(desc(merchantRecoveryProposals.createdAt))
            .limit(limit)
        : await base.orderBy(desc(merchantRecoveryProposals.createdAt)).limit(limit);

      const terms = await ctx.coreDb
        .select()
        .from(merchantRecoveryTerms)
        .orderBy(desc(merchantRecoveryTerms.updatedAt))
        .limit(100);

      return {
        proposals: rows,
        terms,
        mode: process.env.RABBITTY_MCCE_RECOVERY_MODE ?? "proposal",
        engineMode: process.env.RABBITTY_MCCE_MODE ?? "shadow",
      };
    }),

  previewSandboxPurge: godAdminProcedure
    .input(z.object({ affiliateId: z.string() }))
    .query(async ({ ctx, input }) => {
      const [business] = await ctx.coreDb
        .select()
        .from(ownedBusinesses)
        .where(eq(ownedBusinesses.id, input.affiliateId))
        .limit(1);
      if (!business) throw new TRPCError({ code: "NOT_FOUND", message: "Negocio no encontrado" });
      if (!business.sandbox) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "El negocio no está marcado como sandbox" });

      const ids = await sandboxUserIds(ctx.restaurantDb, business.id);
      const userRows = ids.length
        ? await ctx.coreDb
            .select({
              id: users.id,
              earned: users.totalBunzEarned,
              spent: users.totalBunzSpent,
              sandbox: users.sandbox,
            })
            .from(users)
            .where(inArray(users.id, ids))
        : [];

      return {
        business: {
          id: business.id,
          name: business.name,
          bunzBalance: business.bunzBalance,
          creditLimit: business.creditLimit,
        },
        users: userRows,
        count: userRows.length,
        totalEarned: userRows.reduce((acc, u) => acc + Number(u.earned || 0), 0),
        totalSpent: userRows.reduce((acc, u) => acc + Number(u.spent || 0), 0),
      };
    }),

  purgeSandbox: godAdminProcedure
    .input(z.object({ affiliateId: z.string(), confirm: z.literal(true) }))
    .mutation(async ({ ctx, input }) => {
      const [business] = await ctx.coreDb
        .select()
        .from(ownedBusinesses)
        .where(eq(ownedBusinesses.id, input.affiliateId))
        .limit(1);
      if (!business) throw new TRPCError({ code: "NOT_FOUND", message: "Negocio no encontrado" });
      if (!business.sandbox) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "El negocio no está marcado como sandbox" });

      const ids = await sandboxUserIds(ctx.restaurantDb, business.id);

      await ctx.coreDb
        .update(merchantCapacityAccounts)
        .set({
          status: "CLOSED",
          authorizedTotal: 0,
          promoAuthorized: 0,
          creditAuthorized: 0,
          provisioned: 0,
          generated: 0,
          committed: 0,
          available: 0,
          creditOutstanding: 0,
          notes: "Purga de prueba: capacidad retornada/depurada",
          updatedAt: new Date(),
        })
        .where(eq(merchantCapacityAccounts.affiliateId, input.affiliateId));

      await ctx.coreDb
        .update(ownedBusinesses)
        .set({ bunzBalance: 0, creditLimit: 0, creditUsed: 0 })
        .where(eq(ownedBusinesses.id, input.affiliateId));

      if (ids.length) {
        await ctx.coreDb
          .update(users)
          .set({ sandbox: true, totalBunzEarned: 0, totalBunzSpent: 0 })
          .where(inArray(users.id, ids));
      }

      await ctx.coreDb.insert(merchantCapacityEvents).values({
        id: `mce-purge-${crypto.randomUUID()}`,
        affiliateId: input.affiliateId,
        type: "CAPACITY_PURGED",
        actor: String(ctx.userId ?? "god_admin"),
        amount: Number(business.bunzBalance) || 0,
        metadata: {
          usersReset: ids.length,
          note: "Purga de prueba: saldos de negocio y usuarios a cero",
        },
      });

      return { ok: true, usersReset: ids.length };
    }),

  listContractAcceptances: godAdminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.coreDb
      .select()
      .from(auditEntries)
      .where(eq(auditEntries.action, "AFFILIATE_CONTRACT_SIGNED"))
      .orderBy(desc(auditEntries.createdAt))
      .limit(50);

    const ids = Array.from(new Set(rows.map((r) => r.resourceId).filter(Boolean))) as string[];
    const businesses = ids.length
      ? await ctx.coreDb
          .select({ id: ownedBusinesses.id, name: ownedBusinesses.name, sandbox: ownedBusinesses.sandbox })
          .from(ownedBusinesses)
          .where(inArray(ownedBusinesses.id, ids))
      : [];
    const byId = new Map(businesses.map((b) => [b.id, b]));

    return rows.map((r) => {
      let details: Record<string, unknown> = {};
      try {
        details = JSON.parse(r.details || "{}");
      } catch {
        /* detalle inválido */
      }
      return {
        id: r.id,
        businessId: r.resourceId,
        businessName: r.resourceId ? byId.get(r.resourceId)?.name ?? null : null,
        sandbox: r.resourceId ? Boolean(byId.get(r.resourceId)?.sandbox) : false,
        createdAt: r.createdAt,
        details,
      };
    });
  }),
});

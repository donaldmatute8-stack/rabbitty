import { pgTable, text, integer, real, timestamp, boolean, uuid, jsonb, customType, uniqueIndex, index, bigint } from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

const id = () => uuid("id").defaultRandom().$defaultFn(() => crypto.randomUUID()).primaryKey();
const fkId = (field: string) => uuid(field).notNull();
const fkIdOpt = (field: string) => uuid(field);
const timestamps = {
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow(),
};

export const users = pgTable("users", {
  id: id(),
  telegramId: text("telegramId").unique(),
  username: text("username").unique(),
  phoneNumber: text("phoneNumber").unique(),
  firstName: text("firstName"),
  lastName: text("lastName"),
  email: text("email").unique(),
  tonWalletAddress: text("tonWalletAddress").unique(),
  totalBunzEarned: integer("totalBunzEarned").default(0).notNull(),
  totalBunzSpent: integer("totalBunzSpent").default(0).notNull(),
  pendingDebtBunz: integer("pendingDebtBunz").default(0).notNull(), // Offline debt
  visitedBusinesses: integer("visitedBusinesses").default(0).notNull(),
  role: text("role").default("USER").notNull(),
  hasMadeFirstTransaction: boolean("hasMadeFirstTransaction").default(false).notNull(),
  hasEarnedFirstBunz: boolean("hasEarnedFirstBunz").default(false).notNull(),
  /** Última señal de app abierta (para no duplicar push nativo). */
  lastActiveAt: timestamp("lastActiveAt"),
  hops: integer("hops").default(0).notNull(),
  levelId: text("levelId"),
  supportWhatsApp: text("supportWhatsApp"),
  totpSecret: text("totpSecret"),
  totpEnabled: boolean("totpEnabled").default(false).notNull(),
  requireTotpForLogin: boolean("requireTotpForLogin").default(false).notNull(),
  twoFactorMethods: text("twoFactorMethods").default("[]").notNull(), // JSON: ["email","phone"] (OTP); TOTP se deriva de totpEnabled
  ...timestamps,
  scanCode: integer("scanCode").unique(), // Código óptico del RabbittyCode (asignado por el servidor)
  // Rabbitty Score F3 (D-5): campaña de atribución en el alta del cliente.
  // Null = ingresa orgánico. Se captura SOLO en la creación (primera vez vista);
  // no tiene FK a affiliateCampaigns a propósito (id text, sobrevive borrados).
  firstSeenCampaignId: text("firstSeenCampaignId"),
  // Push v2.1 (§2.2/§2.3): categorías silenciadas por el usuario (JSON string array
  // de PushCategoryKey — chat/rewards/orders/proximity/memberships/marketing).
  // CRITICAL (pagos/cuentas) y SYSTEM nunca se silencian — filtrado en el worker.
  pushMutedCategories: text("pushMutedCategories").default("[]").notNull(),
  // Push v2.1 §4 · plano CANAL (H22): campana in-app por Rabbitter. `false` =
  // el usuario no quiere campana, pero el push nativo SÍ llega y marca el badge
  // iOS (semántica tipo Facebook). El plano CATEGORÍA (pushMutedCategories) es
  // independiente y sí apaga ambos. CRITICAL/SYSTEM nunca se silencian.
  /** Avisos importantes por correo (Resend). */
  emailNotifications: boolean("emailNotifications").default(false).notNull(),
  pushInAppEnabled: boolean("pushInAppEnabled").default(true).notNull(),
  // Push v2.1 §2.4: reglas opcionales por Rabbitter (JSON obj — keys opt-in):
  //  proximityAllAlerts  → recibe TODAS las alertas de afiliados al estar cerca
  //                        (sin límite anti-spam de 12h; dedupe ventana 5 min)
  //  Otros keys se ignoran — reglas nuevas se agregan al contrato lib/push/rules.
  pushRules: text("pushRules").default("{}").notNull(),
  /** Usuario de prueba: sus saldos se depuran y no tienen valor real. */
  sandbox: boolean("sandbox").default(false).notNull(),
  /** Evidencia de aceptación de Términos y Aviso de Privacidad. */
  termsAcceptedAt: timestamp("termsAcceptedAt"),
  termsVersion: text("termsVersion"),
  privacyAcceptedAt: timestamp("privacyAcceptedAt"),
  privacyVersion: text("privacyVersion"),
  consentIp: text("consentIp"),
  consentUserAgent: text("consentUserAgent"),
});

export const verificationTokens = pgTable("verificationTokens", {
  identifier: text("identifier").notNull(),
  token: text("token").notNull().primaryKey(),
  expires: timestamp("expires").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
});

export const webSessions = pgTable("webSessions", {
  id: id(),
  jwtToken: text("jwtToken").notNull().unique(),
  userId: fkIdOpt("userId").references(() => users.id),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  /**
   * Contexto del QR de acceso. `audience` distingue admin de impresos para que
   * una sesión de impresos no pueda usarse contra el panel de administración.
   * `origin` es el host que generó el QR y se muestra al teléfono desde el
   * servidor (no desde el query string, que un atacante puede falsificar).
   */
  audience: text("audience"),
  origin: text("origin"),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  /**
   * Código corto de emparejamiento (alternativa al QR). Solo se guarda el HMAC
   * con el secreto compartido; el valor en claro se muestra una vez en el admin
   * y se limpia al reclamar la sesión.
   */
  pairingCodeHash: text("pairingCodeHash"),
}, (t) => [
  index("webSessions_ip_created_idx").on(t.ipAddress, t.createdAt),
  index("webSessions_expires_idx").on(t.expiresAt),
  index("webSessions_pairing_hash_idx").on(t.pairingCodeHash),
]);

export const auditEntries = pgTable("auditEntries", {
  id: id(),
  userId: text("userId"),
  action: text("action").notNull(),
  resource: text("resource").notNull(),
  resourceId: text("resourceId"),
  details: text("details"),
  ipAddress: text("ipAddress"),
  createdAt: timestamp("createdAt").defaultNow(),
});

export const ownedBusinesses = pgTable("ownedBusinesses", {
  id: id(),
  ownerId: fkId("ownerId").references(() => users.id),
  name: text("name").notNull(),
  category: text("category").notNull(),
  // Paso 0: nicho del negocio (restaurant, cafe, barber, fitness…).
  niche: text("niche"),
  /** Re-onboarding de tenants existentes (NULL = pendiente de revisar). */
  onboardingCompletedAt: timestamp("onboardingCompletedAt"),
  description: text("description"),
  address: text("address").notNull(),
  /** Dirección estructurada del local (pickup para proveedores de entrega). */
  addressData: jsonb("addressData"),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  logoUrl: text("logoUrl"),
  gallery: text("gallery").default("[]").notNull(),
  // Sitio web oficial (lo configura el afiliado en el admin). NULL = sin enlace.
  website: text("website"),
  rewardPercentage: integer("rewardPercentage").default(10).notNull(),
  rarity: text("rarity").default("common").notNull(),
  package: text("package"), // Starter, Growth, Pro, Enterprise
  creditLimit: integer("creditLimit").default(0).notNull(), // Máximo de Bunz que puede mintear
  scanCode: integer("scanCode").unique(), // Código óptico del RabbittyCode (asignado por el servidor)
  creditUsed: integer("creditUsed").default(0).notNull(),   // Bunz ya minteados
  givesBunz: boolean("givesBunz").default(true).notNull(),
  acceptsBunz: boolean("acceptsBunz").default(false).notNull(),
  bunzBalance: integer("bunzBalance").default(0).notNull(), // Inventario de Bunz del restaurante
  status: text("status").default("PENDING_VERIFICATION").notNull(),
  verificationMethod: text("verificationMethod"),
  verificationData: text("verificationData"),
  activeDays: text("activeDays").default("[1,2,3,4,5,6,7]").notNull(),
  startTime: text("startTime").default("00:00").notNull(),
  endTime: text("endTime").default("23:59").notNull(),
  timezone: text("timezone").default("America/Mexico_City").notNull(),
  slug: text("slug").unique(),
  chatReplyChannel: text("chatReplyChannel").default("hybrid").notNull(), // 'hybrid' | 'telegram' | 'admin' | 'mobile'
  hops: integer("hops").default(0).notNull(),
  savedCount: integer("savedCount").default(0).notNull(),
  sharedCount: integer("sharedCount").default(0).notNull(),
  /** Cuenta de prueba: su capacidad no tiene valor real y debe depurarse. */
  sandbox: boolean("sandbox").default(false).notNull(),
  /**
   * Cómo participa del ecosistema (ADR-CORE-012).
   *  · POS  = usa el sistema del local (POS, caja, KDS, mesas).
   *  · LITE = solo perfil, respaldo Bunz, ofertas y validación de canjes
   *           desde el teléfono. Sin POS ni comisión por pedido.
   * Lo decide God al aprobar el alta; el tenant no lo edita.
   */
  participationModel: text("participationModel").default("POS").notNull(),
  /**
   * Capacidades activas por negocio (ADR-CORE-012). Defaults por modelo/nicho;
   * God puede ajustarlas. Ej.: un LITE sin Rabbitty Pay, o con él.
   * `{}` = usar los defaults del modelo.
   */
  capabilities: jsonb("capabilities").default({}).notNull(),
  ...timestamps,
});

/** PIN de canjes del negocio (hash con salt; nunca en claro). */
export const businessPins = pgTable("business_pins", {
  businessId: text("businessId").primaryKey(),
  pinHash: text("pinHash").notNull(),
  updatedBy: text("updatedBy"),
  updatedAt: timestamp("updatedAt").defaultNow(),
});

/** MCCE · Cuenta de capacidad comercial del afiliado. */
export const merchantCapacityAccounts = pgTable("merchant_capacity_accounts", {
  affiliateId: text("affiliateId").primaryKey(),
  status: text("status").default("PROPOSED").notNull(), // PROPOSED | AUTHORIZED | ACTIVE | SUSPENDED | CLOSED
  authorizedTotal: real("authorizedTotal").default(0).notNull(),
  promoAuthorized: real("promoAuthorized").default(0).notNull(),
  creditAuthorized: real("creditAuthorized").default(0).notNull(),
  provisioned: real("provisioned").default(0).notNull(),
  generated: real("generated").default(0).notNull(),
  committed: real("committed").default(0).notNull(),
  available: real("available").default(0).notNull(),
  creditOutstanding: real("creditOutstanding").default(0).notNull(),
  creditDisbursed: real("creditDisbursed").default(0).notNull(),
  creditRepaid: real("creditRepaid").default(0).notNull(),
  retainShare: real("retainShare").default(0.4).notNull(),
  coverageDays: integer("coverageDays").default(7).notNull(),
  sandbox: boolean("sandbox").default(false).notNull(),
  notes: text("notes"),
  ...timestamps,
});

/** MCCE · Términos de recuperación por afiliado. */
export const merchantRecoveryTerms = pgTable("merchant_recovery_terms", {
  affiliateId: text("affiliateId").primaryKey(),
  targetMonths: integer("targetMonths").default(18).notNull(),
  minCoverageDays: integer("minCoverageDays").default(7).notNull(),
  rateMin: real("rateMin").default(0.2).notNull(),
  rateMax: real("rateMax").default(0.6).notNull(),
  status: text("status").default("ACTIVE").notNull(), // DRAFT | ACTIVE | SUSPENDED
  acceptedAt: timestamp("acceptedAt"),
  acceptedBy: text("acceptedBy"),
  ...timestamps,
});

/** MCCE · Propuesta de recuperación por ciclo (aceptación del afiliado). */
export const merchantRecoveryProposals = pgTable(
  "merchant_recovery_proposals",
  {
    id: text("id").primaryKey(),
    affiliateId: text("affiliateId").notNull(),
    periodStart: timestamp("periodStart").notNull(),
    periodEnd: timestamp("periodEnd").notNull(),
    grossGenerated: real("grossGenerated").default(0).notNull(),
    proposedRate: real("proposedRate").default(0).notNull(),
    proposedAmount: real("proposedAmount").default(0).notNull(),
    outstandingBefore: real("outstandingBefore").default(0).notNull(),
    outstandingAfter: real("outstandingAfter").default(0).notNull(),
    availableBefore: real("availableBefore").default(0).notNull(),
    availableAfter: real("availableAfter").default(0).notNull(),
    coverageBefore: real("coverageBefore"),
    coverageAfter: real("coverageAfter"),
    status: text("status").default("PENDING").notNull(), // PENDING | ACCEPTED | APPLIED | REJECTED | EXPIRED
    acceptedAt: timestamp("acceptedAt"),
    acceptedBy: text("acceptedBy"),
    evidence: jsonb("evidence"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => [
    index("merchant_recovery_proposals_affiliate_idx").on(t.affiliateId),
    index("merchant_recovery_proposals_status_idx").on(t.status),
  ]
);

/** Re-onboarding de un afiliado existente con enlace de un solo uso. */
export const affiliateReonboardingTokens = pgTable(
  "affiliate_reonboarding_tokens",
  {
    id: id(),
    affiliateId: text("affiliateId").notNull(),
    tokenHash: text("tokenHash").notNull().unique(),
    expiresAt: timestamp("expiresAt").notNull(),
    usedAt: timestamp("usedAt"),
    createdBy: text("createdBy"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => [index("affiliate_reonboarding_affiliate_idx").on(t.affiliateId)]
);

/** MCCE · Eventos append-only de capacidad. */
export const merchantCapacityEvents = pgTable(
  "merchant_capacity_events",
  {
    id: id(),
    affiliateId: text("affiliateId").notNull(),
    type: text("type").notNull(),
    actor: text("actor").default("system").notNull(),
    amount: real("amount").default(0).notNull(),
    metadata: jsonb("metadata"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => [index("merchant_capacity_events_affiliate_idx").on(t.affiliateId)]
);

export const transactions = pgTable("transactions", {
  id: id(),
  userId: fkId("userId").references(() => users.id),
  businessId: fkId("businessId").references(() => ownedBusinesses.id),
  fiatAmount: real("fiatAmount").notNull(),
  bunzMinted: integer("bunzMinted").notNull(),
  status: text("status").default("PENDING").notNull(),
  /** Dato de prueba/mock: no cuenta en economía, reportes ni D-17. */
  isTest: boolean("isTest").default(false).notNull(),
  txHash: text("txHash"),
  errorMessage: text("errorMessage"),
  ticketUrl: text("ticketUrl"),
  createdAt: timestamp("createdAt").defaultNow(),
});

export const pendingVaults = pgTable("pendingVaults", {
  id: id(),
  phoneNumber: text("phoneNumber").notNull(),
  bunzAmount: integer("bunzAmount").notNull(),
  businessId: fkIdOpt("businessId").references(() => ownedBusinesses.id),
  orderId: text("orderId"),
  status: text("status").default("PENDING").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  expiresAt: timestamp("expiresAt").notNull(),
});

export const levels = pgTable("levels", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  requiredHops: integer("requiredHops").notNull(),
  bunzMultiplier: real("bunzMultiplier").default(1.0).notNull(),
  premiumAccess: boolean("premiumAccess").default(false).notNull(),
});

export const hatTricks = pgTable("hat_tricks", {
  id: id(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  rewardHops: integer("rewardHops").default(0).notNull(),
  rewardBunz: integer("rewardBunz").default(0).notNull(),
  conditionType: text("conditionType").notNull(),
  conditionTarget: integer("conditionTarget").notNull(),
  conditionCategory: text("conditionCategory"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
});

export const userHatTricks = pgTable("user_hat_tricks", {
  id: id(),
  userId: fkId("userId").references(() => users.id),
  trickId: fkId("trickId").references(() => hatTricks.id),
  progressValue: integer("progressValue").default(0).notNull(),
  isCompleted: boolean("isCompleted").default(false).notNull(),
  completedAt: timestamp("completedAt"),
});

export const achievements = pgTable("achievements", {
  id: id(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  iconUrl: text("iconUrl").notNull(),
  conditionType: text("conditionType").notNull(),
  conditionTarget: integer("conditionTarget").notNull(),
});

export const userAchievements = pgTable("user_achievements", {
  id: id(),
  userId: fkId("userId").references(() => users.id),
  achievementId: fkId("achievementId").references(() => achievements.id),
  unlockedAt: timestamp("unlockedAt").defaultNow(),
});

export const referrals = pgTable("referrals", {
  id: id(),
  inviterId: fkId("inviterId").references(() => users.id),
  invitedId: fkId("invitedId").references(() => users.id),
  status: text("status").default("PENDING").notNull(),
  rewardAmount: integer("rewardAmount").default(50).notNull(),
  /** Pago del bono (legado o desde el fondo). Null = pendiente. */
  rewardedAt: timestamp("rewardedAt"),
  tranchesPaid: integer("tranchesPaid").default(0).notNull(),
  ledgerEntryId: text("ledgerEntryId"),
  coopAmount: integer("coopAmount").default(0).notNull(),
  treasuryAmount: integer("treasuryAmount").default(0).notNull(),
  coopCommitmentId: text("coopCommitmentId"),
  createdAt: timestamp("createdAt").defaultNow(),
});

/**
 * ── Fondo de crecimiento "La Madriguera" (ADR-CORE-011) ────────────────────
 * Solo tablas de lectura en Fase 1. No mueve Bunz ni toca ledger_entries.
 * El asiento contable vive en `ledger_entries` (restaurant DB) con subject
 * `sys_growth_fund`.
 */
export const fundContributions = pgTable("fund_contributions", {
  id: id(),
  /** coop | user | affiliate | match */
  source: text("source").notNull(),
  /** usr_<uuid> | biz_<uuid> | sys_treasury */
  subjectId: text("subjectId").notNull(),
  amount: integer("amount").notNull(),
  ledgerEntryId: text("ledgerEntryId"),
  program: text("program").default("madriguera").notNull(),
  periodStart: timestamp("periodStart"),
  idempotencyKey: text("idempotencyKey").notNull().unique(),
  ...timestamps,
}, (t) => [
  index("fund_contributions_program_idx").on(t.program, t.createdAt),
  index("fund_contributions_source_idx").on(t.program, t.source, t.createdAt),
]);

export const referralCoopCommitments = pgTable("referral_coop_commitments", {
  id: id(),
  affiliateId: text("affiliateId").notNull(),
  source: text("source").default("coop").notNull(),
  periodStart: timestamp("periodStart").notNull(),
  periodEnd: timestamp("periodEnd").notNull(),
  pctBasis: real("pctBasis"),
  committed: integer("committed").default(0).notNull(),
  spent: integer("spent").default(0).notNull(),
  returned: integer("returned").default(0).notNull(),
  /** ACTIVE | EXHAUSTED | RETURNED | CANCELLED */
  status: text("status").default("ACTIVE").notNull(),
  ...timestamps,
}, (t) => [
  index("referral_coop_commitments_affiliate_idx").on(t.affiliateId, t.status, t.periodStart),
]);

/**
 * ── Ajustes de tesorería con aprobación ──────────────────────────────────────
 * El owner solicita; otro God aprueba. No hay edición directa de saldos.
 */
export const businessBalanceAdjustments = pgTable("business_balance_adjustments", {
  id: id(),
  businessId: text("businessId").notNull(),
  /** BUNZ_BALANCE por ahora. */
  field: text("field").default("BUNZ_BALANCE").notNull(),
  delta: integer("delta").notNull(),
  reason: text("reason").notNull(),
  requestedBy: text("requestedBy").notNull(),
  approvedBy: text("approvedBy"),
  /** PENDING | APPROVED | REJECTED | APPLIED */
  status: text("status").default("PENDING").notNull(),
  idempotencyKey: text("idempotencyKey").notNull().unique(),
  beforeValue: integer("beforeValue"),
  afterValue: integer("afterValue"),
  ledgerEntryId: text("ledgerEntryId"),
  approvedAt: timestamp("approvedAt"),
  appliedAt: timestamp("appliedAt"),
  ...timestamps,
}, (t) => [
  index("business_balance_adjustments_business_idx").on(t.businessId, t.status, t.createdAt),
]);

/**
 * ── Ofertas reales (Stock) ─────────────────────────────────────────────────
 * Lo que el negocio se compromete a honrar con Bunz. La disponibilidad real es
 * `min(stockTotal - stockUsed, floor(bunzBalance / bunzCost))`: nunca se
 * promete más de lo que el respaldo permite.
 */
export const businessOffers = pgTable("business_offers", {
  id: id(),
  businessId: fkId("businessId").references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  branchId: text("branchId"),
  title: text("title").notNull(),
  description: text("description"),
  imageUrl: text("imageUrl"),
  bunzCost: integer("bunzCost").notNull(),
  fiatValue: real("fiatValue"),
  menuItemId: text("menuItemId"),
  stockTotal: integer("stockTotal").default(0).notNull(),
  stockUsed: integer("stockUsed").default(0).notNull(),
  perUserLimit: integer("perUserLimit").default(1).notNull(),
  validFrom: timestamp("validFrom").defaultNow(),
  validUntil: timestamp("validUntil"),
  status: text("status").default("ACTIVE").notNull(), // ACTIVE | PAUSED | SOLD_OUT | EXPIRED
  ...timestamps,
}, (t) => [
  index("business_offers_business_idx").on(t.businessId, t.status, t.createdAt),
  index("business_offers_publicables_idx").on(t.status, t.bunzCost),
]);

/**
 * ── Canjes de oferta ──────────────────────────────────────────────────────
 * `RESERVED` (código emitido, esperando al comercio) → `VALIDATED`.
 * Si expira sin validar, se devuelve el Bunz y se restaura el respaldo.
 */
export const offerRedemptions = pgTable("offer_redemptions", {
  id: id(),
  offerId: text("offerId").notNull(),
  businessId: text("businessId").notNull(),
  userId: text("userId").notNull(),
  code: text("code").notNull(),
  bunzCost: integer("bunzCost").notNull(),
  status: text("status").default("RESERVED").notNull(), // RESERVED | VALIDATED | EXPIRED | CANCELLED
  reservedAt: timestamp("reservedAt").defaultNow(),
  expiresAt: timestamp("expiresAt").notNull(),
  validatedAt: timestamp("validatedAt"),
  validatedBy: text("validatedBy"),
  ledgerEntryId: text("ledgerEntryId"),
  idempotencyKey: text("idempotencyKey").notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("offer_redemptions_code_uidx").on(t.code),
  uniqueIndex("offer_redemptions_idem_uidx").on(t.idempotencyKey),
  index("offer_redemptions_business_idx").on(t.businessId, t.status, t.createdAt),
  index("offer_redemptions_user_idx").on(t.userId, t.offerId, t.status),
]);

export const platformBudgets = pgTable("platform_budgets", {
  id: id(),
  program: text("program").notNull(),
  periodStart: timestamp("periodStart").notNull(),
  periodEnd: timestamp("periodEnd").notNull(),
  budgeted: integer("budgeted").notNull(),
  spent: integer("spent").default(0).notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("platform_budgets_program_period_uidx").on(t.program, t.periodStart),
]);

export const notifications = pgTable("notifications", {
  id: id(),
  userId: fkId("userId").references(() => users.id),
  title: text("title").notNull(),
  message: text("message").notNull(),
  isRead: boolean("isRead").default(false).notNull(),
  type: text("type").default("SYSTEM").notNull(),
  route: text("route"),                                 // deep-link in-app al tocar la notificación
  createdAt: timestamp("createdAt").defaultNow(),
});

/**
 * ── Reacciones a mensajes ── 1 por usuario/emoji/mensaje.
 * Tocar la misma reacción la quita (toggle en el endpoint).
 */
export const messageReactions = pgTable("message_reactions", {
  id: id(),
  messageId: uuid("messageId").notNull(),
  userId: uuid("userId").notNull(),
  emoji: text("emoji").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
}, (table) => [
  uniqueIndex("message_reactions_uq").on(table.messageId, table.userId, table.emoji),
  index("message_reactions_msg_idx").on(table.messageId),
]);

/**
 * ── "Eliminar para mí" ── ocultamiento por usuario.
 * No borra ni modifica el mensaje del otro lado: solo lo esconde para quien lo
 * pide (o cuando ya pasó la ventana de "eliminar para todos").
 */
export const messageHides = pgTable("message_hides", {
  id: id(),
  messageId: uuid("messageId").notNull(),
  userId: uuid("userId").notNull(),
  hiddenAt: timestamp("hiddenAt").defaultNow(),
}, (table) => [
  uniqueIndex("message_hides_uq").on(table.messageId, table.userId),
  index("message_hides_user_idx").on(table.userId),
]);

/**
 * ── Bloqueos entre usuarios (UGC · App Store 1.2) ─────────────────────────
 * Un bloqueo debe persistir y detener mensajes, no ser solo un estado visual.
 * blockerId = quien bloquea · blockedId = quien queda bloqueado.
 */
export const userBlocks = pgTable("user_blocks", {
  id: id(),
  blockerId: text("blockerId").notNull(),
  blockedId: text("blockedId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (t) => [
  uniqueIndex("user_blocks_uq").on(t.blockerId, t.blockedId),
  index("user_blocks_blocked_idx").on(t.blockedId),
]);

export const conversations = pgTable("conversations", {
  // ── Tipo y audiencia (0034) ──
  // kind: DIRECT | GROUP · audience: BUSINESS | PEER
  // BUSINESS = chat con un negocio (server-readable: métricas, disputas).
  // PEER     = entre Rabbitters (privacidad primero: E2E en fase posterior).
  kind: text("kind").default("DIRECT").notNull(),
  audience: text("audience").default("BUSINESS").notNull(),
  // Solo para GROUP: nombre y avatar del grupo (NULL en DIRECT).
  name: text("name"),
  avatarUrl: text("avatarUrl"),
  // Versión de la clave E2E: sube al cambiar miembros ⇒ se regenera la clave.
  e2eKeyVersion: integer("e2eKeyVersion").default(1).notNull(),
  id: id(),
  participant1: text("participant1").notNull(),
  participant2: text("participant2").notNull(),
  participant1TypingAt: timestamp("participant1TypingAt"),
  participant2TypingAt: timestamp("participant2TypingAt"),
  lastMessageAt: timestamp("lastMessageAt").defaultNow(),
  // ── SLA de soporte (solo audience='SUPPORT') ──
  // Estado, primera respuesta humana y cierre. La bandeja God los usa para
  // medir tiempo de respuesta y resolver; el afiliado ve el estado.
  supportStatus: text("supportStatus").default("OPEN").notNull(), // OPEN | PENDING | RESOLVED
  supportPriority: text("supportPriority").default("NORMAL").notNull(), // NORMAL | HIGH
  supportFirstResponseAt: timestamp("supportFirstResponseAt"),
  supportResolvedAt: timestamp("supportResolvedAt"),
  supportAssignee: text("supportAssignee"),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow(),
}, (table) => [
  // Mensajería Fase 0 (plan RABBITTY-MENSAJES-PLAN §4): el inbox y el matcher
  // de conversación por par eran seq scans — índices para ambas orientaciones.
  index("conversations_p1_idx").on(table.participant1, table.participant2, table.updatedAt),
  index("conversations_p2_idx").on(table.participant2, table.participant1, table.updatedAt),
  index("conversations_last_message_idx").on(table.lastMessageAt),
]);

/**
 * ── Miembros de conversación (0035) ── base de los GRUPOS.
 * Un DIRECT sigue usando participant1/2; un GROUP autoriza por aquí.
 * El backfill creó los 2 miembros de cada conversación existente.
 */
export const conversationMembers = pgTable("conversation_members", {
  id: id(),
  conversationId: text("conversationId").notNull(),
  // userId o businessId (mismo criterio que participant1/2)
  userId: text("userId").notNull(),
  role: text("role").default("MEMBER").notNull(), // ADMIN | MEMBER
  joinedAt: timestamp("joinedAt").defaultNow(),
  leftAt: timestamp("leftAt"),
  lastReadAt: timestamp("lastReadAt"),
}, (table) => [
  uniqueIndex("conversation_members_uq").on(table.conversationId, table.userId),
  index("conversation_members_user_idx").on(table.userId),
]);

/**
 * ── E2E del chat (PEER) ── identidad pública por DISPOSITIVO (0037).
 * Solo material público: la clave privada nunca sale del dispositivo.
 */
export const userDeviceKeys = pgTable("user_device_keys", {
  id: id(),
  userId: uuid("userId").notNull(),
  deviceId: text("deviceId").notNull(),
  publicKey: text("publicKey").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  lastSeenAt: timestamp("lastSeenAt").defaultNow(),
}, (table) => [
  uniqueIndex("user_device_keys_uq").on(table.userId, table.deviceId),
]);

/**
 * ── Sobres de la clave de conversación (uno por dispositivo) ──
 * Formato: ephPub(65) || iv(12) || ct — opaco para el servidor.
 */
export const conversationKeys = pgTable("conversation_keys", {
  id: id(),
  conversationId: text("conversationId").notNull(),
  recipientUserId: uuid("recipientUserId").notNull(),
  recipientDeviceId: text("recipientDeviceId").notNull(),
  wrappedKey: text("wrappedKey").notNull(),
  // Versión del sobre: al cambiar miembros del grupo se re-clavea.
  keyVersion: integer("keyVersion").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
}, (table) => [
  uniqueIndex("conversation_keys_uq").on(table.conversationId, table.recipientDeviceId, table.keyVersion),
  index("conversation_keys_user_idx").on(table.recipientUserId),
]);

export const messages = pgTable("messages", {
  id: id(),
  conversationId: fkId("conversationId").references(() => conversations.id, { onDelete: "cascade" }),
  senderId: text("senderId").notNull(),
  content: text("content").notNull(),
  type: text("type").default("TEXT").notNull(),
  metadata: jsonb("metadata"),
  // Mensajería Fase 0.5: idem de envío del cliente — UNIQUE(conversationId,
  // clientMessageId) hace que un reintento del cliente sea el MISMO mensaje,
  // no un duplicado (prerrequisito del outbox at-least-once).
  clientMessageId: text("clientMessageId"),
  readAt: timestamp("readAt"),
  createdAt: timestamp("createdAt").defaultNow(),
  // Editar / borrar (0032). `deletedForAll` oculta para ambos; el contenido se
  // conserva en la fila para auditoría pero la API no lo expone.
  // E2E: `content` guarda base64(iv||ciphertext) cuando encrypted = true.
  encrypted: boolean("encrypted").default(false).notNull(),
  // Con qué versión de llave se cifró (para poder leer historial tras re-clave).
  e2eKeyVersion: integer("e2eKeyVersion"),
  editedAt: timestamp("editedAt"),
  deletedAt: timestamp("deletedAt"),
  deletedForAll: boolean("deletedForAll").default(false).notNull(),
  deletedBy: uuid("deletedBy"),
}, (table) => [
  // Cursor compuesto (createdAt, id) + cobertura del scan de unread.
  index("messages_conv_created_idx").on(table.conversationId, table.createdAt, table.id),
  index("messages_sender_read_idx").on(table.senderId, table.readAt),
  uniqueIndex("messages_client_id_uidx").on(table.conversationId, table.clientMessageId),
]);

export const qrSessions = pgTable("qrSessions", {
  id: id(),
  token: text("token").notNull().unique(),
  userId: fkIdOpt("userId").references(() => users.id),
  status: text("status").default("PENDING").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  expiresAt: timestamp("expiresAt").notNull(),
});

export const reservations = pgTable("reservations", {
  id: id(),
  userId: fkId("userId").references(() => users.id),
  businessId: fkId("businessId").references(() => ownedBusinesses.id),
  title: text("title").notNull(),
  bunzCost: integer("bunzCost").notNull(),
  status: text("status").default("PENDING").notNull(),
  date: timestamp("date").defaultNow(),
  createdAt: timestamp("createdAt").defaultNow(),
});

export const billingProfiles = pgTable("billingProfiles", {
  id: id(),
  userId: fkId("userId").references(() => users.id),
  rfc: text("rfc").notNull(),
  legalName: text("legalName").notNull(),
  taxRegime: text("taxRegime").notNull(),
  zipCode: text("zipCode").notNull(),
  cfdiUse: text("cfdiUse").default("G03").notNull(),
  email: text("email").notNull(),
  isDefault: boolean("isDefault").default(false).notNull(),
  ...timestamps,
});

export const passkeys = pgTable("passkeys", {
  id: id(),
  userId: fkId("userId").references(() => users.id, { onDelete: "cascade" }),
  credentialId: text("credentialId").notNull().unique(),
  publicKey: text("publicKey").notNull(),
  counter: integer("counter").default(0).notNull(),
  transports: text("transports").default("[]").notNull(),
  deviceName: text("deviceName"),
  createdAt: timestamp("createdAt").defaultNow(),
});

export const systemSettings = pgTable("systemSettings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow(),
});

/**
 * ── Live Activity de pedidos (iOS 16.2+) ──
 * Token de push POR ACTIVIDAD (no por device): lo emite el plugin nativo al
 * iniciar la tarjeta en la pantalla de bloqueo. Sirve para refrescar la etapa
 * aunque la app esté suspendida (apns-topic *.push-type.liveactivity).
 */
export const liveActivityTokens = pgTable("live_activity_tokens", {
  id: id(),
  userId: fkId("userId"),
  orderId: text("orderId").notNull(),
  token: text("token").notNull().unique(),
  platform: text("platform").default("ios").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow(),
});

/**
 * ── Presencia de app por SESIÓN (mensajería) ──
 * "En línea" responde a la conectividad de la app, NO al GPS del local. Un
 * usuario puede tener varias sesiones (iPhone + iPad); la presencia agregada se
 * deriva de las sesiones activas con TTL, así un device que cae no apaga al otro.
 */
export const chatConnections = pgTable("chat_connections", {
  id: id(),
  userId: fkId("userId"),
  sessionId: text("sessionId").notNull(),
  platform: text("platform"),
  connectedAt: timestamp("connectedAt").defaultNow(),
  lastSeenAt: timestamp("lastSeenAt").defaultNow(),
  disconnectedAt: timestamp("disconnectedAt"),
});

/**
 * ── Outbox de eventos de chat ──
 * Se escribe en la MISMA transacción del INSERT del mensaje. El worker publica
 * a Centrifugo (at-least-once); el cliente dedupe por `eventId`/`messageId`.
 * Garantiza que nada quede "guardado y nunca avisado".
 */
export const chatEventOutbox = pgTable("chat_event_outbox", {
  id: id(),
  conversationId: text("conversationId").notNull(),
  type: text("type").notNull(), // message.created | message.read | typing
  eventId: text("eventId").notNull().unique(),
  payload: jsonb("payload").notNull(),
  status: text("status").default("QUEUED").notNull(),
  attempts: integer("attempts").default(0).notNull(),
  runAfter: timestamp("runAfter").defaultNow().notNull(),
  lockedUntil: timestamp("lockedUntil"),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow(),
});

/**
 * ── Paso 0 · Nichos ── catálogo de tipos de negocio con sus capacidades.
 * Permite onboarding por nicho sin refactors: cada uno declara qué módulos
 * necesita (mesas, cocina, citas, inventario…).
 */
export const niches = pgTable("niches", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon"),
  order: integer("order").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  capabilities: jsonb("capabilities").default({}).notNull(),
  /** Qué necesita este giro (contexto para Bunzy y para el email de bienvenida). */
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow(),
});

/**
 * ── Solicitudes de nicho ── giros que todavía NO cubrimos.
 * El onboarding las captura con email + WhatsApp obligatorios y dispara un
 * correo de bienvenida personalizado. `isActive` del catálogo manda: si el
 * nicho no está activo, se registra aquí en vez de forzarlo a un nicho ajeno.
 */
export const nicheRequests = pgTable("niche_requests", {
  id: id(),
  niche: text("niche"),
  nicheLabel: text("nicheLabel").notNull(),
  businessName: text("businessName"),
  contactName: text("contactName"),
  email: text("email").notNull(),
  phone: text("phone").notNull(), // E.164 sin '+'
  message: text("message"),
  source: text("source").default("onboarding").notNull(),
  status: text("status").default("PENDING").notNull(), // PENDING | CONTACTED | LAUNCHED | DISCARDED
  userId: uuid("userId"),
  createdAt: timestamp("createdAt").defaultNow(),
  notifiedAt: timestamp("notifiedAt"),
  emailId: text("emailId"),
});

/**
 * ── Terminal POS autorizada (Nivel A) ──
 * El dispositivo se registra UNA vez; el POS obtiene su propia sesión, separada
 * del admin. `deviceKeyHash` = hash del secreto del dispositivo (nunca en claro).
 */
export const posTerminals = pgTable("pos_terminals", {
  id: id(),
  businessId: uuid("businessId"),
  branchId: text("branchId"),
  /** Estación fija de esta terminal (0C-4b). Manda sobre la que pida el cliente. */
  stationId: text("stationId"),
  /** CASHIER | COMANDERO | KDS (ADR-025). */
  kind: text("kind").default("CASHIER").notNull(),
  /** Caja/gaveta que opera esta terminal (varias cajas por sucursal). */
  registerId: text("registerId").default("MAIN").notNull(),
  name: text("name").notNull(),
  platform: text("platform"),
  deviceKeyHash: text("deviceKeyHash").notNull(),
  status: text("status").default("ACTIVE").notNull(), // ACTIVE | REVOKED
  authorizedBy: uuid("authorizedBy"),
  authorizedAt: timestamp("authorizedAt").defaultNow(),
  expiresAt: timestamp("expiresAt"),
  lastSeenAt: timestamp("lastSeenAt"),
  revokedAt: timestamp("revokedAt"),
  revokedBy: uuid("revokedBy"),
});

export const posTerminalSessions = pgTable("pos_terminal_sessions", {
  id: id(),
  terminalId: uuid("terminalId").notNull(),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  revokedAt: timestamp("revokedAt"),
  /** Telemetría de adopción (Fase 2): usos y último uso de la sesión. */
  useCount: integer("useCount").default(0).notNull(),
  lastUsedAt: timestamp("lastUsedAt"),
});

/** Nivel B: turno del empleado sobre la terminal (usa staff.pinCode). */
export const posOperatorSessions = pgTable("pos_operator_sessions", {
  id: id(),
  terminalId: uuid("terminalId").notNull(),
  staffId: text("staffId").notNull(),
  token: text("token").notNull().unique(),
  startedAt: timestamp("startedAt").defaultNow(),
  lastSeenAt: timestamp("lastSeenAt").defaultNow(),
  endedAt: timestamp("endedAt"),
  /** Fin máximo del turno (se renueva al volver a meter el PIN). */
  expiresAt: timestamp("expiresAt"),
});

/** Nivel C (recuperación): solicitud de reautorización aprobada desde el móvil. */
export const posAuthRequests = pgTable("pos_auth_requests", {
  id: id(),
  terminalId: uuid("terminalId").notNull(),
  code: text("code").notNull().unique(),
  requestedById: text("requestedById"),
  status: text("status").default("PENDING").notNull(), // PENDING | APPROVED | DENIED | EXPIRED
  requestedHours: integer("requestedHours").default(12).notNull(),
  requestedAt: timestamp("requestedAt").defaultNow(),
  expiresAt: timestamp("expiresAt").notNull(),
  resolvedAt: timestamp("resolvedAt"),
  resolvedBy: uuid("resolvedBy"),
});

/**
 * ── Renovación de turno POS por el propietario ──────────────────────────────
 *
 * Extiende la vigencia del turno del empleado sin pedirle el PIN otra vez.
 * La autorización es explícita (términos + casilla) y se guarda como evidencia:
 * quién la dio, para qué turno/terminal/empleado, versión del texto, horas,
 * fecha, IP y user-agent.
 */
export const posShiftRenewals = pgTable("pos_shift_renewals", {
  id: id(),
  sessionId: uuid("sessionId").notNull(),
  terminalId: uuid("terminalId").notNull(),
  businessId: text("businessId"),
  /**
   * Sin FK a `users.id` a propósito: en producción `users.id` es `text`
   * (heredado) mientras el esquema Drizzle lo declara `uuid`. La tabla es
   * evidencia de auditoría y no debe impedir borrar/anonimizar un usuario.
   * Todos los ids productivos son UUID válidos, así que la columna es uuid.
   */
  ownerId: uuid("ownerId").notNull(),
  staffId: text("staffId").notNull(),
  termsVersion: text("termsVersion").notNull(),
  extensionHours: integer("extensionHours").notNull(),
  previousExpiresAt: timestamp("previousExpiresAt"),
  newExpiresAt: timestamp("newExpiresAt").notNull(),
  /** admin | app */
  source: text("source").default("admin").notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  acceptedAt: timestamp("acceptedAt").defaultNow().notNull(),
}, (t) => [
  index("pos_shift_renewals_session_idx").on(t.sessionId),
  index("pos_shift_renewals_owner_idx").on(t.ownerId, t.acceptedAt),
]);

/**
 * Idempotencia de avisos de vencimiento (in-app / email). Un aviso por turno,
 * por fecha de expiración y por canal: si el turno se renueva, la nueva fecha
 * genera un aviso nuevo; el mismo vencimiento no se repite.
 */
export const posShiftNotices = pgTable("pos_shift_notices", {
  id: id(),
  sessionId: uuid("sessionId").notNull(),
  /** 8h | 2h | 30m | manual */
  kind: text("kind").notNull(),
  /** inApp | email */
  channel: text("channel").notNull(),
  dedupeKey: text("dedupeKey").notNull().unique(),
  sentAt: timestamp("sentAt").defaultNow().notNull(),
}, (t) => [
  index("pos_shift_notices_session_idx").on(t.sessionId, t.sentAt),
]);

export const treasury = pgTable("treasury", {
  id: id(),
  concept: text("concept").notNull(),
  amount: integer("amount").notNull(),
  type: text("type").notNull(), // 'fee', 'package_sale', 'transfer', etc.
  referenceId: text("referenceId"), // business ID, transaction ID
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow(),
});

export const trustedSessions = pgTable("trustedSessions", {
  id: id(),
  userId: fkId("userId").references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  deviceName: text("deviceName"),
  userAgent: text("userAgent"),
  ipAddress: text("ipAddress"),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
});

export const pushDevices = pgTable("pushDevices", {
  id: id(),
  userId: fkId("userId").references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  platform: text("platform").default("unknown").notNull(), // 'ios' | 'android'
  /** App que posee el token: com.rabbitty.app (Rabbiter) | com.rabbitty.pos (POS). */
  appId: text("appId").default("com.rabbitty.app").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  ...timestamps,
});

/**
 * Rabbitty Mood: Anonymous, aggregated environmental & sensory preferences
 * mood: 'calm' | 'energy' | 'focus' | 'celebration' | 'connection' | 'surprise'
 */
export const moodEvents = pgTable("moodEvents", {
  id: id(),
  userId: text("userId"), // Optional pseudonymized ID for personal recommendations
  businessId: text("businessId").references(() => ownedBusinesses.id, { onDelete: "set null" }),
  mood: text("mood").notNull(), // 'calm' | 'energy' | 'focus' | 'celebration' | 'connection' | 'surprise'
  source: text("source").default("checkin").notNull(), // 'checkin' | 'qr' | 'manual'
  rating: integer("rating"), // Optional 1-5 feedback after experience
  feedbackNote: text("feedbackNote"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/**
 * Contextual campaigns run by affiliates based on atmosphere (e.g. "Pausa Tranquila" in slow hours)
 */
export const moodCampaigns = pgTable("moodCampaigns", {
  id: id(),
  businessId: text("businessId").notNull().references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  targetMood: text("targetMood").notNull(), // Target mood
  rewardBunz: integer("rewardBunz").default(0).notNull(),
  startHour: integer("startHour").default(0).notNull(), // 0-23
  endHour: integer("endHour").default(23).notNull(),   // 0-23
  isActive: boolean("isActive").default(true).notNull(),
  ...timestamps,
});

/**
 * Proof of Atmosphere (PoA): Operational atmosphere recipe activations logged by staff/owner
 */
export const atmosphereInterventions = pgTable("atmosphereInterventions", {
  id: id(),
  businessId: text("businessId").notNull().references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  recipeType: text("recipeType").notNull(), // 'calm' | 'energy' | 'focus' | 'celebration' | 'connection' | 'surprise'
  staffId: text("staffId"), // optional staff who activated it
  soundtrackApplied: text("soundtrackApplied"),
  lightingApplied: text("lightingApplied"),
  roomAction: text("roomAction"),
  notes: text("notes"),
  executedAt: timestamp("executedAt").defaultNow().notNull(),
});

/**
 * Rabbitty Vibe Passport: User stamps for completing stops along curated city routes
 */
export const vibePassportStamps = pgTable("vibePassportStamps", {
  id: id(),
  userId: text("userId").notNull(),
  routeId: text("routeId").notNull(), // e.g. 'deep-work-flow', 'golden-hour-social'
  stopOrder: integer("stopOrder").notNull(), // 1, 2, 3
  businessId: text("businessId").references(() => ownedBusinesses.id, { onDelete: "set null" }),
  vibe: text("vibe").notNull(), // 'focus', 'energy', 'calm', etc.
  transactionId: text("transactionId"), // optional link to verified payment transaction
  stampedAt: timestamp("stampedAt").defaultNow().notNull(),
});

// Custom pgvector type compatible with Neon PostgreSQL.
// pgvector exige el literal `[a,b,c]`; sin toDriver el driver manda un arreglo
// de Postgres `{a,b,c}` y Postgres responde 22P02 "Vector contents must start
// with '['".
const vectorType = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return "vector(1536)";
  },
  toDriver(value: number[]): string {
    return `[${value.join(",")}]`;
  },
  fromDriver(value: unknown): number[] {
    if (Array.isArray(value)) return value as number[];
    if (typeof value === "string") {
      const s = value.trim();
      const inner = s.startsWith("[") ? s.slice(1, -1) : s.replace(/^\{|\}$/g, "");
      return inner ? inner.split(",").map(Number) : [];
    }
    return [];
  },
});

/**
 * 🧠 Knowledge Chunks (RAG Semántico Aislado)
 * Fragmentos indexados con control estricto de ámbito y tenant/business.
 */
export const knowledgeChunks = pgTable(
  "knowledgeChunks",
  {
    id: id(),
    businessId: text("businessId").references(() => ownedBusinesses.id, { onDelete: "cascade" }),
    scope: text("scope").notNull(), // 'GLOBAL' | 'AFFILIATE' | 'SUPPORT' | 'LEGAL'
    sourceType: text("sourceType").notNull(), // 'BUSINESS_PROFILE' | 'FAQ' | 'MENU_ITEM' | 'POLICY'
    sourceId: text("sourceId").notNull(),
    content: text("content").notNull(),
    contentHash: text("contentHash").notNull(),
    embedding: vectorType("embedding"),
    embeddingModel: text("embeddingModel").default("text-embedding-3-small").notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("knowledge_chunks_source_uidx").on(table.sourceType, table.sourceId),
  ]
);

/**
 * 👤 User Memories (MAG Seguro y Controlado)
 * Preferencias declaradas o deducidas de los Rabbitters, con procedencia y expiración.
 */
export const userMemories = pgTable(
  "userMemories",
  {
    id: id(),
    userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(), // e.g. 'dietary_vegan', 'favorite_drink', 'ambiance_preference'
    value: text("value").notNull(),
    confidenceScore: real("confidenceScore").default(1.0).notNull(), // 1.0 = Explícito, <0.8 = Inferencia
    source: text("source").default("EXPLICIT_USER_INPUT").notNull(), // 'EXPLICIT_USER_INPUT' | 'OBSERVED_BEHAVIOR'
    expiresAt: timestamp("expiresAt"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("user_memories_user_key_uidx").on(table.userId, table.key),
  ]
);

/**
 * 🏢 Business Learning Insights
 * Patrones comerciales agregados con muestra, periodo y confianza verificables.
 */
export const businessLearningInsights = pgTable("businessLearningInsights", {
  id: id(),
  businessId: text("businessId").notNull().references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  insightType: text("insightType").notNull(), // 'OPTIMAL_REWARD_RATE' | 'PEAK_MOOD_HOURS' | 'ATMOSPHERE_LIFT'
  periodAnalyzed: text("periodAnalyzed").notNull(), // e.g. 'LAST_30_DAYS'
  sampleSize: integer("sampleSize").notNull(),
  confidenceScore: real("confidenceScore").notNull(),
  recommendation: text("recommendation").notNull(),
  metricsBasis: jsonb("metricsBasis").notNull(),
  calculatedAt: timestamp("calculatedAt").defaultNow().notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
});

/**
 * 📥 Memory Candidates
 * Búfer de extracción asíncrona para no bloquear latencia de chat ni llamadas al LLM.
 */
export const memoryCandidates = pgTable("memoryCandidates", {
  id: id(),
  userId: text("userId").references(() => users.id, { onDelete: "cascade" }),
  businessId: text("businessId").references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  rawInput: text("rawInput").notNull(),
  extractedKey: text("extractedKey").notNull(),
  extractedValue: text("extractedValue").notNull(),
  status: text("status").default("PENDING").notNull(), // 'PENDING' | 'CONSOLIDATED' | 'DISCARDED'
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/**
 * 📣 Bunzy Connect — Broadcasts institucionales
 * Contenido editorial (producto, tips, noticias, avisos) que se distribuye al
 * hilo oficial de Bunzy de cada destinatario. NUNCA es una respuesta de IA.
 */
export const bunzyBroadcasts = pgTable("bunzyBroadcasts", {
  id: id(),
  /** Clave de idempotencia editorial: reintentar el mismo payload no duplica. */
  requestKey: text("requestKey").unique(),
  category: text("category").notNull(), // PRODUCT | TIP | NEWS | SYSTEM
  title: text("title").notNull(),
  body: text("body").notNull(),
  ctaLabel: text("ctaLabel"),
  ctaUrl: text("ctaUrl"),
  mediaKey: text("mediaKey"),
  audienceScope: text("audienceScope").notNull(), // BUSINESS | ALL_AFFILIATES
  audienceFilter: jsonb("audienceFilter"),
  status: text("status").default("DRAFT").notNull(), // DRAFT | PUBLISHED | FAILED
  contentHash: text("contentHash").notNull(),
  createdBy: text("createdBy").notNull(),
  publishedAt: timestamp("publishedAt"),
  scheduledAt: timestamp("scheduledAt"),
  ...timestamps,
}, (table) => [
  index("bunzy_broadcasts_status_idx").on(table.status, table.createdAt),
]);

/**
 * 📬 Bunzy Connect — Deliveries por destinatario
 * Una fila por broadcast+destinatario. El UNIQUE es la garantía de que un
 * reintento no vuelve a entregar el mismo broadcast.
 * Estados: PENDING → CREATED → PUBLISHED → READ · FAILED.
 */
export const bunzyDeliveries = pgTable("bunzyDeliveries", {
  id: id(),
  broadcastId: uuid("broadcastId").notNull().references(() => bunzyBroadcasts.id, { onDelete: "cascade" }),
  recipientType: text("recipientType").notNull(), // BUSINESS | USER
  recipientId: text("recipientId").notNull(),
  conversationId: text("conversationId").notNull(),
  messageId: uuid("messageId"),
  status: text("status").default("PENDING").notNull(), // PENDING | CREATED | PUBLISHED | READ | FAILED
  error: text("error"),
  deliveredAt: timestamp("deliveredAt"),
  readAt: timestamp("readAt"),
  clickedAt: timestamp("clickedAt"),
  /** El destinatario pulsó "Entendido": el comunicado pasa al archivo. */
  archivedAt: timestamp("archivedAt"),
  /** Reintentos de la cola (máx. 3). */
  attempts: integer("attempts").default(0).notNull(),
  /** Lock de la cola: si un worker cae, expira y otro lo retoma. */
  lockedUntil: timestamp("lockedUntil"),
  ...timestamps,
}, (table) => [
  uniqueIndex("bunzy_deliveries_broadcast_recipient_uidx").on(
    table.broadcastId,
    table.recipientType,
    table.recipientId,
  ),
  index("bunzy_deliveries_recipient_idx").on(table.recipientType, table.recipientId),
]);

/**
 * ⚙️ Bunzy Connect — Preferencias por categoría y destinatario.
 * System Notices siempre llegan; el resto se puede apagar.
 */
export const bunzyPreferences = pgTable("bunzyPreferences", {
  id: id(),
  recipientType: text("recipientType").notNull(), // BUSINESS | USER
  recipientId: text("recipientId").notNull(),
  product: boolean("product").default(true).notNull(),
  tips: boolean("tips").default(true).notNull(),
  news: boolean("news").default(true).notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex("bunzy_preferences_recipient_uidx").on(table.recipientType, table.recipientId),
]);

/**
 * 🔁 Bunzy Connect — Series recurrentes (estrategias)
 * Plantillas editoriales que el cron publica con una cadencia fija.
 * PRODUCT no se programa: las actualizaciones de producto son manuales.
 */
export const bunzySeries = pgTable("bunzySeries", {
  id: id(),
  name: text("name").notNull(),
  audienceScope: text("audienceScope").notNull(), // BUSINESS | ALL_AFFILIATES | ALL_RABBITTERS
  businessId: text("businessId"),
  category: text("category").notNull(), // TIP | NEWS | PRODUCT | SYSTEM
  cadenceDays: integer("cadenceDays").notNull(),
  nextRunAt: timestamp("nextRunAt").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  ctaLabel: text("ctaLabel"),
  ctaUrl: text("ctaUrl"),
  active: boolean("active").default(true).notNull(),
  createdBy: text("createdBy").notNull(),
  ...timestamps,
}, (table) => [
  index("bunzy_series_active_next_idx").on(table.active, table.nextRunAt),
]);

/**
 * 📝 Update Log — blog de novedades de producto.
 *
 * Fuente persistente de las actualizaciones que se muestran en `/updates`
 * (app) y que Bunzy Connect enlaza desde los comunicados. El contenido se
 * inyecta desde local (scripts/update-log.mjs) con el slug y la versión como
 * clave estable, de modo que la URL pública no cambia al corregir el texto.
 */
export const updatePosts = pgTable("updatePosts", {
  id: id(),
  slug: text("slug").notNull().unique(),
  version: text("version"),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  body: text("body").notNull(),
  /** PRODUCT | IMPROVEMENT | FIX | SECURITY */
  category: text("category").default("PRODUCT").notNull(),
  tags: jsonb("tags").$type<string[]>().default([]).notNull(),
  coverUrl: text("coverUrl"),
  /** DRAFT | PUBLISHED */
  status: text("status").default("PUBLISHED").notNull(),
  /** GENERAL | BUSINESS | RABBITTER */
  audience: text("audience").default("GENERAL").notNull(),
  publishedAt: timestamp("publishedAt").defaultNow().notNull(),
  createdBy: text("createdBy"),
  ...timestamps,
}, (table) => [
  index("update_posts_status_published_idx").on(table.status, table.publishedAt),
]);

/**
 * ── Releases de la app (Android APK / iOS TestFlight) ──
 * La landing /updates lee la última fila publicada. Publicar un release no
 * requiere deploy: se sube el APK al bucket y se inserta la fila.
 */
export const appReleases = pgTable("app_releases", {
  id: id(),
  /** android | ios */
  platform: text("platform").notNull(),
  version: text("version").notNull(),
  build: integer("build"),
  notes: text("notes"),
  s3Key: text("s3Key"),
  fileSize: bigint("fileSize", { mode: "number" }),
  testflightUrl: text("testflightUrl"),
  /** iOS: URL pública de la App Store (iOS ya está en distribución). */
  appStoreUrl: text("appStoreUrl"),
  /** PUBLISHED | DRAFT */
  status: text("status").default("PUBLISHED").notNull(),
  publishedAt: timestamp("publishedAt").defaultNow().notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex("app_releases_platform_version_build_uidx").on(
    table.platform,
    table.version,
    sql`COALESCE(${table.build}, 0)`,
  ),
  index("app_releases_platform_status_idx").on(table.platform, table.status, table.publishedAt),
]);

/**
 * ── Motor de ciclo de vida ──
 * Journeys con pasos por offset desde la entrada del usuario. El worker crea
 * lifecycle_runs y encola en notifications_outbox (in-app/push/email).
 */
export const lifecycleJourneys = pgTable("lifecycle_journeys", {
  id: id(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  /** RABBITTER | BUSINESS | ALL */
  audience: text("audience").default("RABBITTER").notNull(),
  /** SIGNUP | BUSINESS_APPROVED */
  entryEvent: text("entryEvent").default("SIGNUP").notNull(),
  active: boolean("active").default(true).notNull(),
  ...timestamps,
});

export const lifecycleSteps = pgTable("lifecycle_steps", {
  id: id(),
  journeyId: text("journeyId").notNull().references(() => lifecycleJourneys.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  offsetHours: integer("offsetHours").default(0).notNull(),
  /** ONBOARDING | PRODUCT | MARKETING | RETENTION | WINBACK */
  category: text("category").default("PRODUCT").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  route: text("route"),
  ctaLabel: text("ctaLabel"),
  emailSubject: text("emailSubject"),
  emailSubjectB: text("emailSubjectB"),
  offsetHoursB: integer("offsetHoursB"),
  abSplit: integer("abSplit").default(0).notNull(),
  transactionalEmail: boolean("transactionalEmail").default(false).notNull(),
  active: boolean("active").default(true).notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex("lifecycle_steps_journey_key_uidx").on(table.journeyId, table.key),
  index("lifecycle_steps_journey_order_idx").on(table.journeyId, table.sortOrder),
]);

export const lifecycleRuns = pgTable("lifecycle_runs", {
  id: id(),
  userId: fkId("userId").references(() => users.id, { onDelete: "cascade" }),
  journeyId: text("journeyId").notNull(),
  stepId: text("stepId").notNull(),
  /** SENT | SKIPPED | FAILED */
  status: text("status").default("SENT").notNull(),
  channel: text("channel").default("all").notNull(),
  scheduledAt: timestamp("scheduledAt").notNull(),
  sentAt: timestamp("sentAt"),
  reason: text("reason"),
  variant: text("variant").default("A").notNull(),
  openedAt: timestamp("openedAt"),
  clickedAt: timestamp("clickedAt"),
  unsubscribedAt: timestamp("unsubscribedAt"),
  unsubscribeToken: text("unsubscribeToken"),
  dedupeKey: text("dedupeKey").notNull().unique(),
  createdAt: timestamp("createdAt").defaultNow(),
}, (table) => [
  index("lifecycle_runs_user_idx").on(table.userId, table.createdAt),
  index("lifecycle_runs_status_idx").on(table.status, table.createdAt),
]);

/**
 * ── Suscriptores de novedades/releases ──
 * Lista pública con doble opt-in. No requiere cuenta; el APK se avisa por email.
 */
export const releaseSubscribers = pgTable("release_subscribers", {
  id: id(),
  email: text("email").notNull(),
  locale: text("locale").default("es").notNull(),
  source: text("source"),
  userId: text("userId"),
  /** PENDING | CONFIRMED | UNSUBSCRIBED */
  status: text("status").default("PENDING").notNull(),
  confirmToken: text("confirmToken").notNull(),
  unsubscribeToken: text("unsubscribeToken").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  confirmedAt: timestamp("confirmedAt"),
  unsubscribedAt: timestamp("unsubscribedAt"),
  lastNotifiedAt: timestamp("lastNotifiedAt"),
}, (table) => [
  uniqueIndex("release_subscribers_email_uidx").on(sql`lower(${table.email})`),
  uniqueIndex("release_subscribers_confirm_uidx").on(table.confirmToken),
  uniqueIndex("release_subscribers_unsub_uidx").on(table.unsubscribeToken),
  index("release_subscribers_status_idx").on(table.status, table.createdAt),
]);

/**
 * 🎯 Affiliate Growth Campaigns
 * Modelo persistente y financiero de campañas comerciales activadas por el afiliado.
 */
export const affiliateCampaigns = pgTable("affiliateCampaigns", {
  id: id(),
  businessId: text("businessId").notNull().references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  createdBy: text("createdBy").notNull().references(() => users.id),
  approvedBy: text("approvedBy").references(() => users.id),
  title: text("title").notNull(),
  headline: text("headline").notNull(),
  message: text("message").notNull(),
  campaignType: text("campaignType").notNull(), // 'WINBACK_INACTIVE' | 'OFF_PEAK_BOOST' | 'VIP_LOYALTY' | 'FLASH_OFFER'
  targetSegment: text("targetSegment").notNull(), // 'INACTIVE_25D' | 'VIP_5_VISITS' | 'ALL_CUSTOMERS'
  rewardPercentage: integer("rewardPercentage").notNull(), // % de cashback en Bunz
  maxRewardPerUser: integer("maxRewardPerUser").default(50).notNull(), // Tope máximo de Bunz por usuario
  budgetBunz: integer("budgetBunz").notNull(), // Presupuesto total asignado a la campaña
  budgetSpent: integer("budgetSpent").default(0).notNull(), // Bunz redimidos
  redemptionCount: integer("redemptionCount").default(0).notNull(), // Clientes que redimieron
  startsAt: timestamp("startsAt").defaultNow().notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  status: text("status").default("DRAFT").notNull(), // 'DRAFT' | 'PENDING_APPROVAL' | 'ACTIVE' | 'PAUSED' | 'EXHAUSTED' | 'EXPIRED' | 'CANCELLED'
  approvedAt: timestamp("approvedAt"),
  metadata: jsonb("metadata"), // Razón de Bunzy Co-Pilot, k-anonimato, condiciones
  ...timestamps,
});

/**
 * 🧾 Campaign Redemptions (Atribución y Auditoría ROI)
 * Registra cada redención real ligada a una transacción completada y al ledger.
 */
export const campaignRedemptions = pgTable("campaignRedemptions", {
  id: id(),
  campaignId: fkId("campaignId").references(() => affiliateCampaigns.id, { onDelete: "cascade" }),
  userId: text("userId").notNull().references(() => users.id),
  businessId: text("businessId").notNull().references(() => ownedBusinesses.id),
  transactionId: text("transactionId"), // Referencia a transactions o pos orderId
  bunzAwarded: integer("bunzAwarded").notNull(),
  fiatSpent: real("fiatSpent").default(0).notNull(), // Consumo en fiat que originó el cashback
  idempotencyKey: text("idempotencyKey").notNull().unique(), // Evita doble emisión en reintentos
  redeemedAt: timestamp("redeemedAt").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("campaign_tx_redemption_idx").on(table.campaignId, table.transactionId),
]);



// ─────────────────────────────────────────────────────────────────────────────
// 🎟️  MEMBERSHIPS MODULE — Fase 15.1 (Web2 MVP)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 🗂️ Membership Plans
 * Catálogo de planes que un afiliado crea y configura.
 * `currentVersionId` apunta a la versión publicada activa; permite versionado
 * sin romper suscripciones existentes.
 */
export const membershipPlans = pgTable("membership_plans", {
  id: id(),
  businessId: fkId("businessId").references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  coverImageUrl: text("coverImageUrl"),
  badgeColor: text("badgeColor").default("#E91E63").notNull(),
  /** Nicho para el icono de la tarjeta: cafe, restaurant, gym, bakery… */
  cardNiche: text("cardNiche").default("other").notNull(),
  /** Texto extra de la barra del negocio (a elección del tenant). */
  cardDetail: text("cardDetail"),
  /** Frase inferior de la tarjeta (a elección del tenant). */
  cardTagline: text("cardTagline"),
  // ── Marketplace ───────────────────────────────────────────────────────────
  isMarketplaceVisible: boolean("isMarketplaceVisible").default(false).notNull(),
  category: text("category"),
  tags: jsonb("tags").default([]).notNull(),
  featuredUntil: timestamp("featuredUntil"),
  foundingSlots: integer("foundingSlots"),
  publishedAt: timestamp("publishedAt"),
  isActive: boolean("isActive").default(true).notNull(),
  currentVersionId: fkIdOpt("currentVersionId"), // FK set after insert to avoid circular
  ...timestamps,
});

/**
 * 📋 Membership Plan Versions
 * Cada edición de precio o beneficios crea una nueva versión inmutable.
 * Los suscriptores activos permanecen en su versión hasta que renuevan.
 */
export const membershipPlanVersions = pgTable("membership_plan_versions", {
  id: id(),
  planId: fkId("planId").references(() => membershipPlans.id, { onDelete: "cascade" }),
  versionNumber: integer("versionNumber").notNull(),
  priceFiat: real("priceFiat").notNull(),               // Precio en moneda local (MXN por defecto)
  currency: text("currency").default("MXN").notNull(),
  // 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL' | 'ANNUAL' | 'ONE_TIME'
  billingInterval: text("billingInterval").notNull(),
  // Array de reglas de beneficios: [{ type, targetRefId, quotaPerCycle, cycleResetType, ... }]
  benefitRules: jsonb("benefitRules").notNull(),
  // [] = todas las sucursales; de lo contrario, array de branchIds permitidos
  branchesAllowed: jsonb("branchesAllowed").default([]).notNull(),
  maxMembersLimit: integer("maxMembersLimit"),           // null = ilimitado
  isPublished: boolean("isPublished").default(false).notNull(),
  /** Días de prueba gratis en Stripe (0/null = sin trial). */
  trialDays: integer("trialDays"),
  stripeProductId: text("stripeProductId"),             // Fase 15.1 Stripe Connect
  stripePriceId: text("stripePriceId"),
  ...timestamps,
});

/**
 * 🪪 Membership Subscriptions
 * Registro de un usuario suscrito a un plan concreto.
 * `qrPassSecret` es la semilla TOTP para el QR dinámico del Membership Pass.
 */
export const membershipSubscriptions = pgTable("membership_subscriptions", {
  id: id(),
  userId: fkId("userId").references(() => users.id, { onDelete: "cascade" }),
  businessId: fkId("businessId").references(() => ownedBusinesses.id, { onDelete: "restrict" }),
  planVersionId: fkIdOpt("planVersionId").references(() => membershipPlanVersions.id, { onDelete: "restrict" }),
  // 'ACTIVE' | 'PAST_DUE' | 'GRACE_PERIOD' | 'CANCELLED' | 'EXPIRED' | 'REVOKED'
  status: text("status").notNull(),
  currentPeriodStart: timestamp("currentPeriodStart").notNull(),
  currentPeriodEnd: timestamp("currentPeriodEnd"),       // null = vigencia indefinida (con noExpiration)
  noExpiration: boolean("noExpiration").default(false).notNull(), // indefinida real — revocable
  cancelAtPeriodEnd: boolean("cancelAtPeriodEnd").default(false).notNull(),
  // 'STRIPE' | 'CASH_POS' | 'APPLE_IAP' | 'PROMO' — null para membresías sin pago (cortesía)
  paymentProvider: text("paymentProvider"),
  paymentProviderSubId: text("paymentProviderSubId"),   // Stripe subscription ID, etc.
  qrPassSecret: text("qrPassSecret").notNull(),          // TOTP seed for dynamic QR
  // ── Origen comercial (independiente del proveedor de pago) ──
  membershipOrigin: text("membershipOrigin"),            // PURCHASED | COURTESY | INVITATION | PROMOTIONAL (null=legacy→PURCHASED)
  issuedByUserId: text("issuedByUserId"),                // quién otorgó (cortesía/promo)
  giftNote: text("giftNote"),                            // mensaje personalizado del regalo
  /** MARKETPLACE | POS | GIFT | PROMO | AFFILIATE_PAGE */
  acquisitionSource: text("acquisitionSource"),
  checkoutSessionId: text("checkoutSessionId"),
  referredByUserId: text("referredByUserId"),
  revokedAt: timestamp("revokedAt"),
  revokedByUserId: text("revokedByUserId"),
  revocationReason: text("revocationReason"),
  ...timestamps,
});

/**
 * ✅ Membership Entitlements
 * Derechos activos de una suscripción en el ciclo actual.
 * Se regeneran en cada renovación de ciclo (diario, semanal, mensual, etc.).
 */
export const membershipEntitlements = pgTable("membership_entitlements", {
  id: id(),
  subscriptionId: fkId("subscriptionId").references(() => membershipSubscriptions.id, { onDelete: "cascade" }),
  // 'INCLUDED_PRODUCT' | 'DISCOUNT_PCT' | 'CREDIT_BALANCE' | 'EVENT_ACCESS' | 'BULK_PACK'
  benefitType: text("benefitType").notNull(),
  targetRefId: text("targetRefId"),                     // menuItemId, categoryId, eventId o null (=cualquiera)
  quotaPerCycle: integer("quotaPerCycle").notNull(),
  // 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'FIXED'
  cycleResetType: text("cycleResetType").notNull(),
  currentUsageInCycle: integer("currentUsageInCycle").default(0).notNull(),
  cycleStartDate: timestamp("cycleStartDate").notNull(),
  cycleEndDate: timestamp("cycleEndDate").notNull(),
  discountPct: real("discountPct"),                     // Solo para DISCOUNT_PCT (0-100)
  creditBalance: real("creditBalance"),                 // Solo para CREDIT_BALANCE (fiat)
  ...timestamps,
});

/**
 * 📝 Entitlement Usages
 * Registro atómico e idempotente de cada redención en el POS / kiosco.
 */
export const entitlementUsages = pgTable("entitlement_usages", {
  id: id(),
  entitlementId: fkId("entitlementId").references(() => membershipEntitlements.id, { onDelete: "restrict" }),
  subscriptionId: fkId("subscriptionId").references(() => membershipSubscriptions.id, { onDelete: "restrict" }),
  branchId: text("branchId").notNull(),
  staffId: text("staffId"),                             // ID del empleado que escaneó
  orderId: text("orderId"),                             // Referencia al ticket del POS
  quantityUsed: integer("quantityUsed").default(1).notNull(),
  idempotencyKey: text("idempotencyKey").notNull().unique(), // Evita doble redención en reintentos
  redeemedAt: timestamp("redeemedAt").defaultNow().notNull(),
});

/**
 * ── Preferencias de consumo (2026-11-15) ──
 *
 * "Tarjeta de sellos inteligente": guarda qué consume cada Rabbitter para
 * personalizar el feed y avisar (Bunzy) cuando su saldo alcanza para su
 * favorito. Se infiere de pedidos; las filas explícitas mandan (`explicit`).
 *
 * `businessId` NULL = preferencia global (categoría). La unicidad se parte en
 * dos índices parciales porque en Postgres los NULL no colisionan.
 */
export const userPreferences = pgTable("user_preferences", {
  id: id(),
  // En la base real `users.id` y `ownedBusinesses.id` son text (drift conocido),
  // así que estas FKs también lo son para no romper comparaciones.
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  businessId: text("businessId").references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  /** PRODUCT | CATEGORY */
  kind: text("kind").notNull(),
  refId: text("refId").notNull(),
  label: text("label").notNull(),
  /** 0..1 — participación en el gasto del usuario en ese negocio. */
  score: real("score").default(0).notNull(),
  signalCount: integer("signalCount").default(0).notNull(),
  lastSeenAt: timestamp("lastSeenAt"),
  /** ORDER | MEMBERSHIP | SAVED | CHAT | EXPLICIT */
  source: text("source").default("ORDER").notNull(),
  explicit: boolean("explicit").default(false).notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("user_preferences_business_uq").on(t.userId, t.businessId, t.kind, t.refId).where(sql`${t.businessId} is not null`),
  uniqueIndex("user_preferences_global_uq").on(t.userId, t.kind, t.refId).where(sql`${t.businessId} is null`),
  index("user_preferences_user_idx").on(t.userId),
]);

/**
 * ── Lista de deseos (2026-11-16) ──
 * Una lista por usuario. Los deseos pueden ser de catálogo (PRODUCT) o libres
 * (CUSTOM, con monto). Compartir es por grupo (la "madriguera" son los grupos
 * de chat). Los deseos caducan a 90 días y se pueden regalar ("me apunto").
 */
export const wishlists = pgTable("wishlists", {
  id: id(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title"),
  /** PRIVATE | CIRCLE | LINK */
  visibility: text("visibility").default("PRIVATE").notNull(),
  birthdayAt: timestamp("birthdayAt"),
  isActive: boolean("isActive").default(true).notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("wishlists_user_uq").on(t.userId),
]);

export const wishlistItems = pgTable("wishlist_items", {
  id: id(),
  wishlistId: uuid("wishlistId").notNull().references(() => wishlists.id, { onDelete: "cascade" }),
  /** PRODUCT | CUSTOM */
  kind: text("kind").notNull(),
  businessId: text("businessId").references(() => ownedBusinesses.id, { onDelete: "set null" }),
  menuItemId: text("menuItemId"),
  title: text("title").notNull(),
  imageUrl: text("imageUrl"),
  priceSnapshot: real("priceSnapshot"),
  note: text("note"),
  priority: integer("priority").default(0).notNull(),
  /** ACTIVE | GIFTED | PURCHASED | EXPIRED */
  status: text("status").default("ACTIVE").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  ...timestamps,
}, (t) => [
  index("wishlist_items_list_idx").on(t.wishlistId, t.status),
]);

export const wishlistShares = pgTable("wishlist_shares", {
  id: id(),
  wishlistId: uuid("wishlistId").notNull().references(() => wishlists.id, { onDelete: "cascade" }),
  groupId: text("groupId").notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("wishlist_shares_uq").on(t.wishlistId, t.groupId),
]);

export const wishlistPledges = pgTable("wishlist_pledges", {
  id: id(),
  itemId: uuid("itemId").notNull().references(() => wishlistItems.id, { onDelete: "cascade" }),
  giverId: text("giverId").notNull().references(() => users.id, { onDelete: "cascade" }),
  message: text("message"),
  /** PLEDGED | CANCELLED */
  status: text("status").default("PLEDGED").notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("wishlist_pledges_uq").on(t.itemId, t.giverId),
]);

/**
 * ── Avisos de preferencia enviados (medición) ──
 * Permite medir apertura/conversión y aplicar anti-spam (72 h por favorito,
 * 3 por semana). La entrega real sigue por `notifications_outbox`.
 */
export const preferenceNudges = pgTable("preference_nudges", {
  id: id(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  businessId: text("businessId").notNull().references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  preferenceId: uuid("preferenceId").notNull().references(() => userPreferences.id, { onDelete: "cascade" }),
  /** BALANCE_ENOUGH | PROMO | CHURN_RISK | DAY_PART */
  reason: text("reason").notNull(),
  channel: text("channel").default("push").notNull(),
  /** treatment | control — A/B del aviso (control se registra pero no se envía). */
  arm: text("arm").default("treatment").notNull(),
  sentAt: timestamp("sentAt").defaultNow().notNull(),
  openedAt: timestamp("openedAt"),
  convertedAt: timestamp("convertedAt"),
  dedupeKey: text("dedupeKey").notNull().unique(),
});
/**
 * Vale de regalo prepagado (Fase 3). Se paga con Stripe Connect al negocio
 * (comisión 8 % de plataforma) y se canjea en caja con el código.
 */
/**
 * Premio tangible por reto de membresía (definido por el negocio).
 * No emite Bunz: es un gesto en mostrador (upgrade, prioridad, cortesía).
 */
export const membershipMissionRewards = pgTable("membership_mission_rewards", {
  id: id(),
  businessId: text("businessId").notNull().references(() => ownedBusinesses.id, { onDelete: "cascade" }),
  /** VISITS_WEEK | BENEFITS_MONTH | RENEWAL */
  missionId: text("missionId").notNull(),
  label: text("label").notNull(),
  description: text("description"),
  isActive: boolean("isActive").default(true).notNull(),
  ...timestamps,
}, (t) => [
  uniqueIndex("mission_rewards_uq").on(t.businessId, t.missionId),
]);

export const wishlistGifts = pgTable("wishlist_gifts", {
  id: id(),
  itemId: uuid("itemId").notNull().references(() => wishlistItems.id, { onDelete: "cascade" }),
  giverId: text("giverId").notNull().references(() => users.id, { onDelete: "cascade" }),
  amount: real("amount").notNull(),
  currency: text("currency").default("MXN").notNull(),
  /** PENDING | PAID | REDEEMED | EXPIRED | REFUNDED */
  status: text("status").default("PENDING").notNull(),
  paymentProvider: text("paymentProvider"),
  providerSessionId: text("providerSessionId"),
  providerPaymentIntentId: text("providerPaymentIntentId"),
  voucherCode: text("voucherCode").unique(),
  paidAt: timestamp("paidAt"),
  claimedAt: timestamp("claimedAt"),
  expiresAt: timestamp("expiresAt"),
  ...timestamps,
}, (t) => [
  index("wishlist_gifts_item_idx").on(t.itemId),
  index("wishlist_gifts_code_idx").on(t.voucherCode),
]);


// ─────────────────────────────────────────────────────────────────────────────
// 🔮 WEB2.5 - NOT ACTIVE
// Schema preparado para la capa NFT de credenciales verificables.
// No conectar routers ni UI hasta Fase 15.3.
// ─────────────────────────────────────────────────────────────────────────────

export const membershipNftCredentials = pgTable("membership_nft_credentials", {
  id: id(),
  subscriptionId: fkId("subscriptionId").references(() => membershipSubscriptions.id, { onDelete: "cascade" }),
  network: text("network"),                             // 'base' | 'polygon' | 'ton'
  contractAddress: text("contractAddress"),
  tokenId: text("tokenId"),
  walletAddress: text("walletAddress"),
  // 'NOT_STARTED' | 'PENDING' | 'MINTED' | 'FAILED' | 'REVOKED'
  mintStatus: text("mintStatus").default("NOT_STARTED").notNull(),
  txHash: text("txHash"),
  metadataUri: text("metadataUri"),
  ...timestamps,
});


// ─────────────────────────────────────────────────────────────────────────────
// 🎁 Referidos de membresías
// El tenant elige la recompensa de un catálogo cerrado. La recompensa en Bunz se
// paga con la bóveda del comercio (`ownedBusinesses.bunzBalance`), nunca se mintea
// de la nada: es gasto de marketing con presupuesto y topes.
// ─────────────────────────────────────────────────────────────────────────────

export const membershipReferralPrograms = pgTable("membership_referral_programs", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  businessId: text("businessId").notNull(),
  isActive: boolean("isActive").default(false).notNull(),
  /** 'NONE' | 'BUNZ' | 'DISCOUNT_PCT' | 'EXTRA_TRIAL_DAYS' */
  rewardType: text("rewardType").default("BUNZ").notNull(),
  bunzAmount: integer("bunzAmount").default(100).notNull(),
  discountPct: integer("discountPct").default(10).notNull(),
  extraTrialDays: integer("extraTrialDays").default(14).notNull(),
  /** 'FIRST_ACTIVATION' | 'FIRST_REDEMPTION' */
  triggerEvent: text("triggerEvent").default("FIRST_ACTIVATION").notNull(),
  maxRewardsMonthly: integer("maxRewardsMonthly").default(5).notNull(),
  maxRewardsTotal: integer("maxRewardsTotal").default(100).notNull(),
  /** Horas mínimas de antigüedad de la cuenta del referido (anti-abuso). */
  minReferredAccountAgeHours: integer("minReferredAccountAgeHours").default(0).notNull(),
  notes: text("notes"),
  ...timestamps,
}, (t) => [
  uniqueIndex("membership_referral_programs_business_uidx").on(t.businessId),
]);

export const membershipReferralRewards = pgTable("membership_referral_rewards", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  businessId: text("businessId").notNull(),
  referrerUserId: text("referrerUserId"),
  referredUserId: text("referredUserId"),
  subscriptionId: text("subscriptionId"),
  planId: text("planId"),
  rewardType: text("rewardType").notNull(),
  /** Bunz o días según el tipo. */
  value: integer("value").default(0).notNull(),
  /** 'GRANTED' | 'PENDING' | 'SKIPPED' */
  status: text("status").default("GRANTED").notNull(),
  reason: text("reason"),
  ledgerKey: text("ledgerKey"),
  grantedAt: timestamp("grantedAt"),
  ...timestamps,
}, (t) => [
  // Un solo premio por referido y negocio, de por vida.
  uniqueIndex("membership_referral_rewards_referred_uidx").on(t.businessId, t.referredUserId),
  index("membership_referral_rewards_referrer_idx").on(t.referrerUserId, t.createdAt),
]);

// ── Reconciliation Requests (conciliación de recompensas) ────────────────────
// El Rabbitter reclama una recompensa no entregada; el afiliado resuelve comercial;
// God Admin autoriza la entrega. Los montos son SNAPSHOT server-side al reclamar.
// La entrega reutiliza el mint idempotente existente (pos_rwd_<orderId>) — nunca mintea
// por declaración: restituye la diferencia demostrable (ver informe de compatibilidad).

export const reconciliationRequests = pgTable("reconciliationRequests", {
  id: id(),
  orderId: text("orderId").notNull().unique(),          // 1 conciliación por orden
  userId: text("userId").notNull(),                     // rabbitter reclamante (comprador)
  businessId: text("businessId").notNull(),             // negocio involucrado (text ids en prod)
  branchId: text("branchId"),                           // branch donde compró (si se resolvió)
  // ── Snapshot contable al momento de la petición ──
  expectedBunz: integer("expectedBunz").notNull(),      // lo que correspondía (server calc)
  creditedBunz: integer("creditedBunz").default(0).notNull(),  // ya acreditado en ledger
  pendingBunz: integer("pendingBunz").default(0).notNull(),    // pendiente en vault
  claimedBunz: integer("claimedBunz").notNull(),        // diferencia = lo reclamable
  rewardRuleRef: text("rewardRuleRef"),                 // p.ej. "rewardPercentage:15"
  // ── Evidencia ──
  note: text("note").notNull(),                         // motivo obligatorio del rabbitter
  evidenceUrl: text("evidenceUrl"),                     // evidencia opcional (futura)
  // ── Máquina de estados ──
  // PENDING_AFFILIATE → AFFILIATE_APPROVED | AFFILIATE_REJECTED → PENDING_GOD
  //   → DELIVERY_PROCESSING → DELIVERED | GOD_REJECTED
  status: text("status").default("PENDING_AFFILIATE").notNull(),
  affiliateNote: text("affiliateNote"),
  affiliateUserId: text("affiliateUserId"),             // quién resolvió (owner/staff)
  godNote: text("godNote"),                             // motivo obligatorio de la decisión god
  godUserId: text("godUserId"),                         // quién autorizó/rechazó
  ledgerEntryId: text("ledgerEntryId"),                 // movimiento contable resultante
  idempotencyKey: text("idempotencyKey").notNull(),     // pos_rwd_<orderId> (referencia)
  deliveryAttempts: integer("deliveryAttempts").default(0).notNull(),
  affiliateRespondedAt: timestamp("affiliateRespondedAt"),
  godResolvedAt: timestamp("godResolvedAt"),
  deliveredAt: timestamp("deliveredAt"),
  ...timestamps,
});


// ── Presence Sessions (permanencia de rabbitters en los negocios) ─────────────
// Se abre con confirmación GPS ("¿Estás en X?") o check-in por escaneo; los pings
// de ubicación la refrescan mientras el usuario sigue cerca; se cierra lazy
// (lastPingAt antiguo) o al abrir sesión en OTRO negocio (se movió).

export const presenceSessions = pgTable("presenceSessions", {
  id: id(),
  userId: text("userId").notNull(),
  businessId: text("businessId").notNull(),
  source: text("source").default("gps").notNull(),   // gps | scan
  startedAt: timestamp("startedAt").notNull(),
  lastPingAt: timestamp("lastPingAt").notNull(),
  endedAt: timestamp("endedAt"),                     // null = sesión abierta
  ...timestamps,
});


// ── Behavior Rules (motor de reglas de comportamiento para afiliados) ─────────
// El afiliado crea reglas sobre comportamientos de rabbitters (permanencia alta
// con poco consumo, churn de recurrentes, afinidad cruzada) y envía acciones
// (promo push o regalo de Bunz) con presupuesto — envío server-side, auditado.

export const behaviorRules = pgTable("behaviorRules", {
  id: id(),
  businessId: text("businessId").notNull(),
  name: text("name").notNull(),
  triggerType: text("triggerType").notNull(),        // HIGH_DWELL_LOW_SPEND | CHURNED_REGULAR | CROSS_AFFINITY
  triggerParams: jsonb("triggerParams").notNull(),   // params según tipo
  action: jsonb("action").notNull(),                 // { type: 'PROMO'|'BUNZ', bunzAmount?, title, message }
  isActive: boolean("isActive").default(true).notNull(),
  budgetBunz: integer("budgetBunz").default(0).notNull(),   // para acciones BUNZ (0 = promo sin costo)
  budgetSpent: integer("budgetSpent").default(0).notNull(),
  ...timestamps,
});

// ── Membership Relations ──────────────────────────────────────────────────────

export const membershipPlansRelations = relations(membershipPlans, ({ one, many }) => ({
  business: one(ownedBusinesses, { fields: [membershipPlans.businessId], references: [ownedBusinesses.id] }),
  versions: many(membershipPlanVersions),
}));

export const membershipPlanVersionsRelations = relations(membershipPlanVersions, ({ one, many }) => ({
  plan: one(membershipPlans, { fields: [membershipPlanVersions.planId], references: [membershipPlans.id] }),
  subscriptions: many(membershipSubscriptions),
}));

export const membershipSubscriptionsRelations = relations(membershipSubscriptions, ({ one, many }) => ({
  user: one(users, { fields: [membershipSubscriptions.userId], references: [users.id] }),
  business: one(ownedBusinesses, { fields: [membershipSubscriptions.businessId], references: [ownedBusinesses.id] }),
  planVersion: one(membershipPlanVersions, { fields: [membershipSubscriptions.planVersionId], references: [membershipPlanVersions.id] }),
  entitlements: many(membershipEntitlements),
  nftCredential: one(membershipNftCredentials, { fields: [membershipSubscriptions.id], references: [membershipNftCredentials.subscriptionId] }),
}));

export const membershipEntitlementsRelations = relations(membershipEntitlements, ({ one, many }) => ({
  subscription: one(membershipSubscriptions, { fields: [membershipEntitlements.subscriptionId], references: [membershipSubscriptions.id] }),
  usages: many(entitlementUsages),
}));

export const entitlementUsagesRelations = relations(entitlementUsages, ({ one }) => ({
  entitlement: one(membershipEntitlements, { fields: [entitlementUsages.entitlementId], references: [membershipEntitlements.id] }),
  subscription: one(membershipSubscriptions, { fields: [entitlementUsages.subscriptionId], references: [membershipSubscriptions.id] }),
}));

export const membershipNftCredentialsRelations = relations(membershipNftCredentials, ({ one }) => ({
  subscription: one(membershipSubscriptions, { fields: [membershipNftCredentials.subscriptionId], references: [membershipSubscriptions.id] }),
}));

export const reconciliationRequestsRelations = relations(reconciliationRequests, ({ one }) => ({
  user: one(users, { fields: [reconciliationRequests.userId], references: [users.id] }),
}));


// ── Notificaciones v2.1: outbox durable + registro de entrega ── (Docs/PUSH-NOTIFICATIONS-PLAN.md)
export const notificationsOutbox = pgTable("notifications_outbox", {
  id: id(),
  userId: fkId("userId").references(() => users.id),
  type: text("type").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  route: text("route"),
  data: jsonb("data"),
  dedupeKey: text("dedupeKey").unique(),
  priority: text("priority").default("normal").notNull(),
  status: text("status").default("QUEUED").notNull(), // QUEUED | PROCESSED | FAILED
  attempts: integer("attempts").default(0).notNull(),
  runAfter: timestamp("runAfter").defaultNow().notNull(),
  // Lease de concurrencia: worker con claim activo (SKIP LOCKED); null = libre.
  // Expira sola — si un worker muere a mitad del fan-out, la fila vuelve a la cola.
  lockedUntil: timestamp("lockedUntil"),
  ...timestamps,
});

export const notificationDeliveries = pgTable("notificationDeliveries", {
  id: id(),
  notificationId: text("notificationId").notNull(),
  deviceId: text("deviceId"),
  channel: text("channel").notNull(), // APNs | inApp
  // QUEUED | SENT | PROVIDER_ACCEPTED | DELIVERED | OPENED | RETRYING | FAILED | SKIPPED
  status: text("status").notNull(),
  reason: text("reason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

// ─────────────────────────────────────────────────────────────────────────────
// RABBIT CHAIR — solicitudes de acceso a la landing privada (migración 0024)
// ─────────────────────────────────────────────────────────────────────────────
export const rabbitChairRequests = pgTable("rabbit_chair_requests", {
  id: id(),
  businessId: text("businessId"),
  businessName: text("businessName"),
  email: text("email").notNull(),
  name: text("name"),
  note: text("note"),
  /** PENDING | APPROVED | REJECTED */
  status: text("status").default("PENDING").notNull(),
  /** Token firmado entregado al aprobar (null mientras esté pendiente). */
  token: text("token"),
  resolvedAt: timestamp("resolvedAt"),
  resolvedBy: text("resolvedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (t) => [
  index("rabbit_chair_requests_status_idx").on(t.status, t.createdAt),
]);

// ─────────────────────────────────────────────────────────────────────────────
// ROADMAP 2027 — landing pública + tablero privado (migración 0051)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Árbol del roadmap: workstream → milestone → task.
 * `isPublic` controla qué ve la landing; el tablero privado ve todo.
 */
export const roadmapItems = pgTable("roadmap_items", {
  id: id(),
  parentId: uuid("parentId"),
  /** workstream | milestone | task */
  type: text("type").notNull(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  summary: text("summary"),
  detail: text("detail"),
  /** PLANNED | IN_PROGRESS | BLOCKED | DONE | PAUSED */
  status: text("status").default("PLANNED").notNull(),
  /** P0 | P1 | P2 | P3 */
  priority: text("priority"),
  /** Rol o persona responsable (en público se muestran roles, no correos). */
  owner: text("owner"),
  startDate: timestamp("startDate"),
  dueDate: timestamp("dueDate"),
  isPublic: boolean("isPublic").default(true).notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  tags: jsonb("tags").default([]).notNull(),
  metadata: jsonb("metadata").default({}).notNull(),
  ...timestamps,
}, (t) => [
  index("roadmap_items_parent_idx").on(t.parentId),
  index("roadmap_items_type_idx").on(t.type),
  index("roadmap_items_public_idx").on(t.isPublic),
]);

/** Bitácora del roadmap. `visibility = PUBLIC` sale en la landing. */
export const roadmapNotes = pgTable("roadmap_notes", {
  id: id(),
  itemId: uuid("itemId"),
  body: text("body").notNull(),
  /** PUBLIC | PRIVATE */
  visibility: text("visibility").default("PRIVATE").notNull(),
  author: text("author"),
  /** Slug de /updates para enlazar la novedad publicada. */
  updateSlug: text("updateSlug"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, (t) => [
  index("roadmap_notes_item_idx").on(t.itemId, t.createdAt),
  index("roadmap_notes_visibility_idx").on(t.visibility, t.createdAt),
]);

/** Agenda interna (Marco + colaboradores). No se publica. */
export const roadmapEvents = pgTable("roadmap_events", {
  id: id(),
  title: text("title").notNull(),
  description: text("description"),
  startsAt: timestamp("startsAt").notNull(),
  endsAt: timestamp("endsAt"),
  attendees: jsonb("attendees").default([]).notNull(),
  location: text("location"),
  /** PLANNED | CONFIRMED | DONE | CANCELLED */
  status: text("status").default("PLANNED").notNull(),
  /** PRIVATE | TEAM (si algún día se comparte con el equipo) */
  visibility: text("visibility").default("PRIVATE").notNull(),
  createdBy: text("createdBy"),
  ...timestamps,
}, (t) => [
  index("roadmap_events_starts_idx").on(t.startsAt),
]);

/** Métricas del tablero (valor actual vs meta). */
export const roadmapMetrics = pgTable("roadmap_metrics", {
  id: id(),
  key: text("key").notNull().unique(),
  label: text("label").notNull(),
  value: text("value"),
  target: text("target"),
  unit: text("unit"),
  period: text("period"),
  isPublic: boolean("isPublic").default(true).notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  ...timestamps,
}, (t) => [
  index("roadmap_metrics_public_idx").on(t.isPublic, t.sortOrder),
]);

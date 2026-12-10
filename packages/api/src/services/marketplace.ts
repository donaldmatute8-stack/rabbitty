import { and, eq, inArray, ne, sql } from "drizzle-orm";
import {
  aggregatorConnections,
  branches,
  menuCategories,
  menuItems,
  orders,
  restaurants,
} from "@rabbitty/database-restaurant/schema";
import { ownedBusinesses } from "@rabbitty/database-core/schema";
import { getCoreDb, getRestaurantDb } from "../db";
import { pushStoreMenu, setStoreStatus, uberEatsConfigured, uberEatsEnv } from "./uberEats";

/**
 * ── Marketplaces (Uber Eats y futuros) ──────────────────────────────────────
 *
 * Fuente única de la conexión marketplace ↔ sucursal. La usan el panel del
 * afiliado (LITE) y el admin; antes el upsert vivía duplicado en el router.
 *
 * Reglas:
 *   · El `storeId` es del NEGOCIO y lo emite Uber. Nunca se inventa.
 *   · Las credenciales (`UBER_EATS_*`) son de Rabbitty, no del tenant: si
 *     faltan, la conexión queda PENDING y la UI lo dice sin fingir éxito.
 *   · Un `storeId` pertenece a una sola sucursal (el webhook resuelve por ahí).
 *   · La autoridad de la sucursal se valida en servidor; el `businessId` que
 *     manda el cliente es una propuesta, no un permiso.
 */

export type MarketplaceProvider = "UBER_EATS" | "RAPPI" | "DIDIFOOD";
export type MarketplaceStepState = "done" | "pending" | "manual" | "blocked";

export type MarketplaceStep = {
  id: "account" | "store" | "platform" | "menu" | "orders";
  label: string;
  detail: string;
  state: MarketplaceStepState;
};

export type MarketplaceConnectionView = {
  id: string;
  provider: MarketplaceProvider;
  storeId: string | null;
  status: "PENDING" | "CONNECTED" | "DISABLED";
  autoAccept: boolean;
  menuSyncEnabled: boolean;
  deliveryMode: "PLATFORM" | "BYOC";
  lastSyncAt: string | null;
};

export type MarketplaceProviderView = {
  id: MarketplaceProvider;
  label: string;
  available: boolean;
  reason: string | null;
  merchantUrl: string | null;
  connection: MarketplaceConnectionView | null;
  steps: MarketplaceStep[];
  ordersReceived: number;
};

export type MarketplaceOverview = {
  success: true;
  business: { id: string; name: string; participationModel: string | null };
  branch: { id: string; name: string } | null;
  branches: Array<{ id: string; name: string }>;
  platform: { uberEatsConfigured: boolean; environment: "sandbox" | "production"; missing: string[] };
  providers: MarketplaceProviderView[];
};

export class MarketplaceError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "MarketplaceError";
    this.code = code;
  }
}

export const MARKETPLACE_PROVIDERS: Array<{
  id: MarketplaceProvider;
  label: string;
  available: boolean;
  reason: string | null;
  merchantUrl: string | null;
}> = [
  {
    id: "UBER_EATS",
    label: "Uber Eats",
    available: true,
    reason: null,
    merchantUrl: "https://merchants.ubereats.com",
  },
  {
    id: "RAPPI",
    label: "Rappi",
    available: false,
    reason: "Requiere convenio de partner con Rappi. Todavía no hay integración construida.",
    merchantUrl: null,
  },
  {
    id: "DIDIFOOD",
    label: "DiDi Food",
    available: false,
    reason: "Requiere convenio de partner con DiDi Food. Todavía no hay integración construida.",
    merchantUrl: null,
  },
];

// ── Sucursales ──────────────────────────────────────────────────────────────

export async function listBusinessBranches(businessId: string) {
  const db = getRestaurantDb();
  return db
    .select({ id: branches.id, name: branches.name })
    .from(branches)
    .innerJoin(restaurants, eq(restaurants.id, branches.restaurantId))
    .where(and(eq(restaurants.businessId, businessId), eq(branches.isActive, true)))
    .orderBy(branches.createdAt);
}

/** Valida que la sucursal pertenezca al negocio (autoridad en servidor). */
export async function assertBranchOwnership(businessId: string, branchId?: string | null): Promise<string> {
  const rows = await listBusinessBranches(businessId);
  if (rows.length === 0) {
    throw new MarketplaceError(
      "SIN_SUCURSAL",
      "Tu negocio no tiene una sucursal activa. Contacta a soporte para crearla.",
    );
  }
  if (!branchId) return rows[0]!.id;
  const match = rows.find((b) => b.id === branchId);
  if (!match) throw new MarketplaceError("SUCURSAL_AJENA", "Esa sucursal no pertenece a tu negocio.");
  return match.id;
}

// ── Lectura ─────────────────────────────────────────────────────────────────

export async function getMarketplaceOverview(input: {
  businessId: string;
  branchId?: string | null;
}): Promise<MarketplaceOverview> {
  const coreDb = getCoreDb();
  const restaurantDb = getRestaurantDb();

  const [business] = await coreDb
    .select({
      id: ownedBusinesses.id,
      name: ownedBusinesses.name,
      participationModel: ownedBusinesses.participationModel,
    })
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, input.businessId))
    .limit(1);

  if (!business) throw new MarketplaceError("NEGOCIO_NO_ENCONTRADO", "No encontramos tu negocio.");

  const branchRows = await listBusinessBranches(input.businessId);
  const platformReady = uberEatsConfigured();
  const environment = uberEatsEnv();

  // Conexiones de todas las sucursales activas del negocio (una por sucursal).
  const branchIds = branchRows.map((b) => b.id);
  const connections = branchIds.length
    ? await restaurantDb
        .select()
        .from(aggregatorConnections)
        .where(
          and(
            eq(aggregatorConnections.provider, "UBER_EATS"),
            inArray(aggregatorConnections.branchId, branchIds),
          ),
        )
    : [];
  const connectionByBranch = new Map(connections.map((c) => [c.branchId, c]));

  /**
   * Sucursal objetivo: la pedida (si es suya), la que ya tiene conexión, o la
   * más antigua. Sin esto, un negocio con sucursal Sandbox (626) caía en ella.
   */
  const branch =
    (input.branchId ? branchRows.find((b) => b.id === input.branchId) : null) ??
    branchRows.find((b) => connectionByBranch.has(b.id)) ??
    branchRows[0] ??
    null;

  let connection: MarketplaceConnectionView | null = null;
  let ordersReceived = 0;

  if (branch) {
    const row = connectionByBranch.get(branch.id);
    if (row) {
      connection = {
        id: row.id,
        provider: "UBER_EATS",
        storeId: row.storeId ?? null,
        status: (row.status as MarketplaceConnectionView["status"]) ?? "PENDING",
        autoAccept: Boolean(row.autoAccept),
        menuSyncEnabled: Boolean(row.menuSyncEnabled),
        deliveryMode: row.deliveryMode === "BYOC" ? "BYOC" : "PLATFORM",
        lastSyncAt: row.lastSyncAt ? new Date(row.lastSyncAt).toISOString() : null,
      };
    }

    const [countRow] = await restaurantDb
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(
        and(eq(orders.branchId, branch.id), eq(orders.externalProvider, "UBER_EATS")),
      );
    ordersReceived = Number(countRow?.n ?? 0);
  }

  const hasStore = Boolean(connection?.storeId);
  const menuPublished = Boolean(connection?.lastSyncAt);

  const uberEatsSteps: MarketplaceStep[] = [
    {
      id: "account",
      label: "Da de alta tu negocio en Uber Eats",
      detail:
        "Uber Eats aprueba la tienda y emite su Store ID. Es un trámite con Uber, no con Rabbitty.",
      state: "manual",
    },
    {
      id: "store",
      label: "Guarda tu Store ID en Rabbitty",
      detail: hasStore
        ? `Conectado: ${connection?.storeId}`
        : "Pega el identificador que te dio Uber Eats Manager.",
      state: hasStore ? "done" : "pending",
    },
    {
      id: "platform",
      label: "Rabbitty conectado con la API de Uber",
      detail: platformReady
        ? `Aprobado (${environment}).`
        : "En trámite con Uber. No depende de ti; te avisamos al quedar.",
      state: platformReady ? "done" : "blocked",
    },
    {
      id: "menu",
      label: "Publica tu menú",
      detail: menuPublished
        ? `Última publicación: ${new Date(connection!.lastSyncAt!).toLocaleDateString("es-MX")}`
        : "Publica el menú para que Uber muestre tus productos.",
      state: menuPublished ? "done" : hasStore && platformReady ? "pending" : "blocked",
    },
    {
      id: "orders",
      label: "Recibe tu primer pedido",
      detail:
        ordersReceived > 0
          ? `${ordersReceived} pedido${ordersReceived === 1 ? "" : "s"} recibido${ordersReceived === 1 ? "" : "s"}.`
          : "Cuando entre un pedido, aparece en Pedidos y en tu operación.",
      state: ordersReceived > 0 ? "done" : "pending",
    },
  ];

  const providers: MarketplaceProviderView[] = MARKETPLACE_PROVIDERS.map((provider) => {
    if (provider.id === "UBER_EATS") {
      return {
        ...provider,
        connection,
        steps: uberEatsSteps,
        ordersReceived,
      };
    }
    return { ...provider, connection: null, steps: [], ordersReceived: 0 };
  });

  return {
    success: true,
    business: {
      id: business.id,
      name: business.name,
      participationModel: business.participationModel ?? null,
    },
    branch,
    branches: branchRows,
    platform: {
      uberEatsConfigured: platformReady,
      environment,
      missing: platformReady ? [] : ["UBER_EATS_CLIENT_ID", "UBER_EATS_CLIENT_SECRET"],
    },
    providers,
  };
}

// ── Escritura ───────────────────────────────────────────────────────────────

/**
 * Guarda (o actualiza) la tienda de marketplace de una sucursal.
 * `businessId` es opcional: el admin ya trae la sucursal autorizada en contexto;
 * el portal del afiliado sí lo manda y aquí se valida.
 */
export async function connectMarketplace(input: {
  branchId?: string | null;
  businessId?: string | null;
  storeId: string;
  autoAccept?: boolean;
  deliveryMode?: "PLATFORM" | "BYOC";
  menuSyncEnabled?: boolean;
}): Promise<{ connectionId: string; status: "PENDING" | "CONNECTED"; updated: boolean }> {
  const db = getRestaurantDb();
  const storeId = String(input.storeId ?? "").trim();

  if (storeId.length < 2 || storeId.length > 120) {
    throw new MarketplaceError("STORE_ID_INVALIDO", "El Store ID no es válido.");
  }

  const branchId = input.businessId
    ? await assertBranchOwnership(input.businessId, input.branchId)
    : input.branchId;

  if (!branchId) {
    throw new MarketplaceError("SIN_SUCURSAL", "No hay una sucursal para conectar el marketplace.");
  }

  // Un storeId solo puede pertenecer a una sucursal: el webhook resuelve por ahí.
  const [claimed] = await db
    .select({ branchId: aggregatorConnections.branchId })
    .from(aggregatorConnections)
    .where(
      and(
        eq(aggregatorConnections.provider, "UBER_EATS"),
        eq(aggregatorConnections.storeId, storeId),
        ne(aggregatorConnections.branchId, branchId),
      ),
    )
    .limit(1);

  if (claimed) {
    throw new MarketplaceError(
      "STORE_ID_OCUPADO",
      "Ese Store ID ya está conectado a otra sucursal. Revisa el identificador.",
    );
  }

  const status: "PENDING" | "CONNECTED" = uberEatsConfigured() ? "CONNECTED" : "PENDING";
  const values = {
    status,
    storeId,
    deliveryMode: input.deliveryMode ?? "PLATFORM",
    autoAccept: input.autoAccept ?? false,
    menuSyncEnabled: input.menuSyncEnabled ?? true,
    updatedAt: new Date(),
  };

  const [row] = await db
    .insert(aggregatorConnections)
    .values({ provider: "UBER_EATS", branchId, ...values })
    .onConflictDoUpdate({
      target: [aggregatorConnections.provider, aggregatorConnections.branchId],
      set: values,
    })
    .returning({ id: aggregatorConnections.id });

  if (!row?.id) throw new MarketplaceError("CONEXION_NO_CREADA", "No se pudo guardar la conexión.");

  return { connectionId: row.id, status, updated: true };
}

export async function disconnectMarketplace(input: {
  branchId?: string | null;
  businessId?: string | null;
  provider?: MarketplaceProvider;
}): Promise<{ success: true }> {
  const db = getRestaurantDb();
  const provider = input.provider ?? "UBER_EATS";

  const branchId = input.businessId
    ? await assertBranchOwnership(input.businessId, input.branchId)
    : input.branchId;

  if (!branchId) {
    throw new MarketplaceError("SIN_SUCURSAL", "No hay una sucursal para desconectar.");
  }

  await db
    .update(aggregatorConnections)
    .set({ status: "DISABLED", updatedAt: new Date() })
    .where(
      and(
        eq(aggregatorConnections.provider, provider),
        eq(aggregatorConnections.branchId, branchId),
      ),
    );

  return { success: true };
}

/** Menú de Uber Eats a partir del catálogo real de la sucursal. */
async function buildStoreMenuPayload(branchId: string) {
  const db = getRestaurantDb();

  const categories = await db
    .select({ id: menuCategories.id, name: menuCategories.name, sortOrder: menuCategories.sortOrder })
    .from(menuCategories)
    .where(eq(menuCategories.branchId, branchId));

  const items = await db
    .select({
      id: menuItems.id,
      categoryId: menuItems.categoryId,
      name: menuItems.name,
      description: menuItems.description,
      price: menuItems.price,
      isActive: menuItems.isActive,
      isAvailable: menuItems.isAvailable,
    })
    .from(menuItems)
    .where(eq(menuItems.branchId, branchId));

  return {
    menus: [
      {
        id: `rabbitty-${branchId}`,
        title: { translations: { es: "Menú" } },
        service_availability: [{ day_of_week: "monday" }],
        category_ids: categories.map((c) => `cat-${c.id}`),
        categories: categories.map((c) => ({
          id: `cat-${c.id}`,
          title: { translations: { es: c.name } },
          entities: items
            .filter((i) => i.categoryId === c.id && i.isActive)
            .map((i) => ({
              id: `item-${i.id}`,
              title: { translations: { es: i.name } },
              description: i.description ? { translations: { es: i.description } } : undefined,
              price_info: { price: Math.round(Number(i.price) * 100), currency_code: "MXN" },
              suspension_info: i.isAvailable
                ? undefined
                : { suspension: { suspend_until: 4102444800 } },
            })),
        })),
      },
    ],
  };
}

export type MarketplaceActionResult = {
  success: boolean;
  reason?: string;
  message?: string;
  storeId?: string;
};

export async function publishMarketplaceMenu(input: {
  branchId: string;
  businessId?: string | null;
}): Promise<MarketplaceActionResult> {
  const db = getRestaurantDb();

  if (input.businessId) {
    await assertBranchOwnership(input.businessId, input.branchId);
  }

  if (!uberEatsConfigured()) {
    return {
      success: false,
      reason: "UBER_EATS_NO_CREDENTIALS",
      message:
        "Rabbitty aún no tiene la aprobación de Uber Eats. Tu tienda queda guardada y se publica al aprobarse.",
    };
  }

  const [connection] = await db
    .select()
    .from(aggregatorConnections)
    .where(
      and(
        eq(aggregatorConnections.provider, "UBER_EATS"),
        eq(aggregatorConnections.branchId, input.branchId),
      ),
    )
    .limit(1);

  if (!connection?.storeId) {
    return {
      success: false,
      reason: "SIN_TIENDA",
      message: "Primero guarda tu Store ID de Uber Eats.",
    };
  }

  const menu = await buildStoreMenuPayload(input.branchId);
  const result = await pushStoreMenu(connection.storeId, menu);
  if (!result.ok) {
    return {
      success: false,
      reason: "UBER_MENU_SYNC_FAILED",
      message: result.error ?? `HTTP ${result.status}`,
    };
  }

  await db
    .update(aggregatorConnections)
    .set({ lastSyncAt: new Date(), updatedAt: new Date() })
    .where(eq(aggregatorConnections.id, connection.id));

  return { success: true, storeId: connection.storeId };
}

export async function setMarketplaceOnline(input: {
  branchId: string;
  businessId?: string | null;
  online: boolean;
}): Promise<MarketplaceActionResult> {
  const db = getRestaurantDb();

  if (input.businessId) {
    await assertBranchOwnership(input.businessId, input.branchId);
  }

  if (!uberEatsConfigured()) {
    return {
      success: false,
      reason: "UBER_EATS_NO_CREDENTIALS",
      message: "Falta la aprobación de Uber Eats para abrir o pausar la tienda.",
    };
  }

  const [connection] = await db
    .select({ storeId: aggregatorConnections.storeId })
    .from(aggregatorConnections)
    .where(
      and(
        eq(aggregatorConnections.provider, "UBER_EATS"),
        eq(aggregatorConnections.branchId, input.branchId),
      ),
    )
    .limit(1);

  if (!connection?.storeId) {
    return { success: false, reason: "SIN_TIENDA", message: "Primero guarda tu Store ID." };
  }

  const result = await setStoreStatus(connection.storeId, input.online ? "ONLINE" : "OFFLINE");
  if (!result.ok) {
    return {
      success: false,
      reason: "UBER_STORE_STATUS_FAILED",
      message: result.error ?? `HTTP ${result.status}`,
    };
  }
  return { success: true, storeId: connection.storeId };
}

// ── Registros incompletos (para el recordatorio) ────────────────────────────

export type IncompleteMarketplaceSetup = {
  businessId: string;
  businessName: string;
  branchId: string;
  branchName: string;
  ownerId: string;
  hasStore: boolean;
};

/**
 * Conexiones de marketplace que el negocio empezó y no terminó (sin Store ID o
 * en PENDING). Son las únicas que reciben recordatorio: nadie más es molestado.
 */
export async function listIncompleteMarketplaceSetups(): Promise<IncompleteMarketplaceSetup[]> {
  const restaurantDb = getRestaurantDb();
  const coreDb = getCoreDb();

  const rows = await restaurantDb
    .select({
      businessId: restaurants.businessId,
      branchId: branches.id,
      branchName: branches.name,
      storeId: aggregatorConnections.storeId,
      status: aggregatorConnections.status,
      createdAt: aggregatorConnections.createdAt,
    })
    .from(aggregatorConnections)
    .innerJoin(branches, eq(branches.id, aggregatorConnections.branchId))
    .innerJoin(restaurants, eq(restaurants.id, branches.restaurantId))
    .where(
      and(
        eq(aggregatorConnections.provider, "UBER_EATS"),
        eq(branches.isActive, true),
        ne(aggregatorConnections.status, "DISABLED"),
      ),
    );

  // Tope de cortesía: se recuerda máximo 90 días desde que empezó el registro.
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const pending = rows.filter(
    (r) =>
      (!r.storeId || r.status === "PENDING") &&
      (!r.createdAt || new Date(r.createdAt).getTime() >= cutoff),
  );
  if (pending.length === 0) return [];

  const businessIds = [...new Set(pending.map((r) => r.businessId).filter(Boolean))] as string[];
  if (businessIds.length === 0) return [];

  const businesses = await coreDb
    .select({
      id: ownedBusinesses.id,
      name: ownedBusinesses.name,
      ownerId: ownedBusinesses.ownerId,
      status: ownedBusinesses.status,
    })
    .from(ownedBusinesses)
    .where(inArray(ownedBusinesses.id, businessIds));

  const byId = new Map(businesses.map((b) => [b.id, b]));

  return pending
    .map((row) => {
      const biz = row.businessId ? byId.get(row.businessId) : undefined;
      if (!biz || biz.status !== "APPROVED" || !biz.ownerId) return null;
      return {
        businessId: biz.id,
        businessName: biz.name,
        branchId: row.branchId,
        branchName: row.branchName,
        ownerId: biz.ownerId,
        hasStore: Boolean(row.storeId),
      } satisfies IncompleteMarketplaceSetup;
    })
    .filter((v): v is IncompleteMarketplaceSetup => Boolean(v));
}

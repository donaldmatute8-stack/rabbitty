import { sql } from "./db";

/**
 * Datos públicos del roadmap vivo.
 *
 * La landing de `rabbitty.me` lee directo de las tablas `roadmap_*` filtrando
 * lo público. El tablero privado (admin.rabbitty.me/roadmap) es la fuente de
 * escritura. Si la base no responde, la página cae a la vista estratégica sin
 * inventar avances.
 */

export type RoadmapItemType = "workstream" | "milestone" | "task";

export type PublicRoadmapItem = {
  id: string;
  parentId: string | null;
  type: RoadmapItemType;
  slug: string;
  title: string;
  summary: string | null;
  status: string;
  priority: string | null;
  owner: string | null;
  dueDate: string | null;
  isPublic: boolean;
  sortOrder: number;
};

export type PublicRoadmapMetric = {
  key: string;
  label: string;
  value: string | null;
  target: string | null;
  unit: string | null;
  period: string | null;
};

export type PublicRoadmapNote = {
  id: string;
  body: string;
  createdAt: string | null;
  updateSlug: string | null;
};

export type PublicUpdate = {
  slug: string;
  title: string;
  summary: string | null;
  publishedAt: string | null;
};

export type RoadmapData = {
  items: PublicRoadmapItem[];
  metrics: PublicRoadmapMetric[];
  notes: PublicRoadmapNote[];
  updates: PublicUpdate[];
  source: "live" | "fallback";
};

const FALLBACK_ITEMS: PublicRoadmapItem[] = [
  {
    id: "fallback-growth",
    parentId: null,
    type: "workstream",
    slug: "growth-network",
    title: "Local Growth Network",
    summary: "Adquisición, onboarding y activación localidad por localidad.",
    status: "IN_PROGRESS",
    priority: "P0",
    owner: "Growth",
    dueDate: null,
    isPublic: true,
    sortOrder: 10,
  },
  {
    id: "fallback-commerce",
    parentId: null,
    type: "workstream",
    slug: "commerce-admin",
    title: "Commerce + Admin",
    summary: "Pedidos, catálogo, inventario y operación diaria.",
    status: "IN_PROGRESS",
    priority: "P0",
    owner: "Producto",
    dueDate: null,
    isPublic: true,
    sortOrder: 20,
  },
  {
    id: "fallback-exchange",
    parentId: null,
    type: "workstream",
    slug: "exchange",
    title: "Rabbitty Exchange",
    summary: "Inventario comercial convertido en distribución y adquisición.",
    status: "PLANNED",
    priority: "P1",
    owner: "Founder",
    dueDate: null,
    isPublic: true,
    sortOrder: 30,
  },
  {
    id: "fallback-plus",
    parentId: null,
    type: "workstream",
    slug: "plus",
    title: "Rabbitty Plus",
    summary: "Membresía de beneficios, experiencias y ahorro real.",
    status: "PLANNED",
    priority: "P1",
    owner: "Producto",
    dueDate: null,
    isPublic: true,
    sortOrder: 40,
  },
];

const FALLBACK_METRICS: PublicRoadmapMetric[] = [
  { key: "affiliates", label: "Comercios afiliados", value: "0", target: "50", unit: "comercios", period: "Bucerías" },
  { key: "active", label: "Comercios activos", value: "0", target: "30", unit: "comercios", period: "Bucerías" },
  { key: "operating", label: "Operando en Rabbitty", value: "0", target: "10", unit: "comercios", period: "Bucerías" },
  { key: "rabbiters", label: "Rabbiters registrados", value: "0", target: "1,000", unit: "usuarios", period: "Bucerías" },
];

const FALLBACK_DATA: RoadmapData = {
  items: FALLBACK_ITEMS,
  metrics: FALLBACK_METRICS,
  notes: [],
  updates: [],
  source: "fallback",
};

function toIso(value: unknown): string | null {
  if (!value) return null;
  const date = new Date(value as string | Date);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function loadRoadmapData(): Promise<RoadmapData> {
  const client = sql;
  if (!client) return FALLBACK_DATA;

  try {
    const [itemRows, metricRows, noteRows, updateRows] = await Promise.all([
      client`
        select "id","parentId","type","slug","title","summary","status","priority",
               "owner","dueDate","isPublic","sortOrder"
        from "roadmap_items"
        where "isPublic" = true
        order by "sortOrder" asc, "dueDate" asc nulls last, "createdAt" asc
      `,
      client`
        select "key","label","value","target","unit","period"
        from "roadmap_metrics"
        where "isPublic" = true
        order by "sortOrder" asc, "label" asc
      `,
      client`
        select "id","body","createdAt","updateSlug"
        from "roadmap_notes"
        where "visibility" = 'PUBLIC'
        order by "createdAt" desc
        limit 8
      `,
      client`
        select "slug","title","summary","publishedAt"
        from "updatePosts"
        where "status" = 'PUBLISHED' and "audience" in ('GENERAL','BUSINESS')
        order by "publishedAt" desc
        limit 3
      `,
    ]);

    return {
      items: (itemRows as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        parentId: row.parentId ? String(row.parentId) : null,
        type: String(row.type) as RoadmapItemType,
        slug: String(row.slug),
        title: String(row.title),
        summary: row.summary ? String(row.summary) : null,
        status: String(row.status ?? "PLANNED"),
        priority: row.priority ? String(row.priority) : null,
        owner: row.owner ? String(row.owner) : null,
        dueDate: toIso(row.dueDate),
        isPublic: Boolean(row.isPublic),
        sortOrder: Number(row.sortOrder ?? 0),
      })),
      metrics: (metricRows as Record<string, unknown>[]).map((row) => ({
        key: String(row.key),
        label: String(row.label),
        value: row.value ? String(row.value) : null,
        target: row.target ? String(row.target) : null,
        unit: row.unit ? String(row.unit) : null,
        period: row.period ? String(row.period) : null,
      })),
      notes: (noteRows as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        body: String(row.body),
        createdAt: toIso(row.createdAt),
        updateSlug: row.updateSlug ? String(row.updateSlug) : null,
      })),
      updates: (updateRows as Record<string, unknown>[]).map((row) => ({
        slug: String(row.slug),
        title: String(row.title),
        summary: row.summary ? String(row.summary) : null,
        publishedAt: toIso(row.publishedAt),
      })),
      source: "live",
    };
  } catch (error) {
    console.error("[roadmap-landing] no se pudo leer la base:", error);
    return FALLBACK_DATA;
  }
}

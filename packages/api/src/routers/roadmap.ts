import crypto from "node:crypto";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  roadmapEvents,
  roadmapItems,
  roadmapMetrics,
  roadmapNotes,
} from "@rabbitty/database-core";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, type Context } from "../trpc";
import { isGodAdminIdentity } from "../services/god2fa";
import { isRoadmapEditor } from "../services/roadmapAccess";

/**
 * ── Roadmap 2027 · tablero privado ──────────────────────────────────────────
 *
 * La landing pública lee directo de las tablas `roadmap_*` filtrando
 * `isPublic`/`visibility`. Este router es la única superficie de escritura y
 * exige sesión + allowlist (`ROADMAP_PRIVATE_EMAILS`) o God Admin con 2FA.
 */

type CoreDb = Context["coreDb"];
type ItemType = "workstream" | "milestone" | "task";

const itemInput = z.object({
  id: z.string().uuid().optional(),
  parentId: z.string().uuid().nullable().optional(),
  type: z.enum(["workstream", "milestone", "task"]),
  title: z.string().min(2).max(180),
  summary: z.string().max(800).nullable().optional(),
  detail: z.string().max(12000).nullable().optional(),
  status: z.enum(["PLANNED", "IN_PROGRESS", "BLOCKED", "DONE", "PAUSED"]).optional(),
  priority: z.enum(["P0", "P1", "P2", "P3"]).nullable().optional(),
  owner: z.string().max(120).nullable().optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  isPublic: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  tags: z.array(z.string().max(60)).max(20).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const idInput = z.object({ id: z.string().uuid() });

const noteInput = z.object({
  itemId: z.string().uuid().nullable().optional(),
  body: z.string().min(3).max(6000),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).optional(),
  updateSlug: z.string().max(140).nullable().optional(),
});

const eventInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(2).max(180),
  description: z.string().max(3000).nullable().optional(),
  startsAt: z.string().min(4),
  endsAt: z.string().nullable().optional(),
  attendees: z.array(z.string().max(120)).max(30).optional(),
  location: z.string().max(200).nullable().optional(),
  status: z.enum(["PLANNED", "CONFIRMED", "DONE", "CANCELLED"]).optional(),
});

const metricInput = z.object({
  id: z.string().uuid().optional(),
  key: z.string().min(1).max(80),
  label: z.string().min(2).max(120),
  value: z.string().max(80).nullable().optional(),
  target: z.string().max(80).nullable().optional(),
  unit: z.string().max(40).nullable().optional(),
  period: z.string().max(60).nullable().optional(),
  isPublic: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

const roadmapEditorProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!isRoadmapEditor(ctx.user?.email)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "El roadmap completo es privado.",
    });
  }
  // God Admin: defensa en profundidad además del gate del dashboard.
  if (isGodAdminIdentity(ctx.user?.email) && !ctx.god2faVerified) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Verifica el segundo factor del God Admin.",
    });
  }
  return next();
});

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function assertParent(
  db: CoreDb,
  type: ItemType,
  parentId: string | null | undefined,
): Promise<void> {
  if (type === "workstream") {
    if (parentId) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Un workstream no tiene padre." });
    }
    return;
  }
  if (!parentId) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Falta el elemento padre." });
  }
  const [parent] = await db
    .select({ id: roadmapItems.id, type: roadmapItems.type })
    .from(roadmapItems)
    .where(eq(roadmapItems.id, parentId))
    .limit(1);
  if (!parent) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "El elemento padre no existe." });
  }
  const expected = type === "milestone" ? "workstream" : "milestone";
  if (parent.type !== expected) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Un ${type} debe colgar de un ${expected}.`,
    });
  }
}

async function uniqueSlug(db: CoreDb, base: string, ignoreId?: string): Promise<string> {
  const clean = slugify(base) || `item-${crypto.randomBytes(3).toString("hex")}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = attempt === 0 ? clean : `${clean}-${crypto.randomBytes(2).toString("hex")}`;
    const [hit] = await db
      .select({ id: roadmapItems.id })
      .from(roadmapItems)
      .where(eq(roadmapItems.slug, candidate))
      .limit(1);
    if (!hit || hit.id === ignoreId) return candidate;
  }
  return `${clean}-${crypto.randomUUID().slice(0, 8)}`;
}

export const roadmapRouter = router({
  tree: roadmapEditorProcedure.query(async ({ ctx }) => {
    const [items, notes, events, metrics] = await Promise.all([
      ctx.coreDb
        .select()
        .from(roadmapItems)
        .orderBy(asc(roadmapItems.sortOrder), asc(roadmapItems.createdAt)),
      ctx.coreDb.select().from(roadmapNotes).orderBy(desc(roadmapNotes.createdAt)).limit(300),
      ctx.coreDb.select().from(roadmapEvents).orderBy(asc(roadmapEvents.startsAt)).limit(200),
      ctx.coreDb
        .select()
        .from(roadmapMetrics)
        .orderBy(asc(roadmapMetrics.sortOrder), asc(roadmapMetrics.label)),
    ]);

    const updatedAt = items.reduce<Date | null>((latest, item) => {
      const value = item.updatedAt ?? item.createdAt;
      if (!value) return latest;
      return !latest || value > latest ? value : latest;
    }, null);

    return { items, notes, events, metrics, updatedAt };
  }),

  upsertItem: roadmapEditorProcedure.input(itemInput).mutation(async ({ ctx, input }) => {
    const existing = input.id
      ? (
          await ctx.coreDb
            .select()
            .from(roadmapItems)
            .where(eq(roadmapItems.id, input.id))
            .limit(1)
        )[0]
      : null;

    if (input.id && !existing) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Elemento no encontrado." });
    }

    const type = existing?.type ? (existing.type as ItemType) : input.type;
    const parentId = input.parentId === undefined ? (existing?.parentId ?? null) : input.parentId;
    if (parentId === input.id) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Un elemento no puede ser su propio padre.",
      });
    }
    await assertParent(ctx.coreDb, type, parentId);

    const now = new Date();
    if (existing) {
      const [updated] = await ctx.coreDb
        .update(roadmapItems)
        .set({
          parentId,
          title: input.title.trim(),
          summary: input.summary === undefined ? existing.summary : input.summary,
          detail: input.detail === undefined ? existing.detail : input.detail,
          status: input.status ?? existing.status,
          priority: input.priority === undefined ? existing.priority : input.priority,
          owner: input.owner === undefined ? existing.owner : input.owner,
          startDate:
            input.startDate === undefined ? existing.startDate : parseDate(input.startDate),
          dueDate: input.dueDate === undefined ? existing.dueDate : parseDate(input.dueDate),
          isPublic: input.isPublic ?? existing.isPublic,
          sortOrder: input.sortOrder ?? existing.sortOrder,
          tags: input.tags ?? (existing.tags as string[]),
          metadata: input.metadata ?? (existing.metadata as Record<string, unknown>),
          updatedAt: now,
        })
        .where(eq(roadmapItems.id, existing.id))
        .returning();
      return updated;
    }

    const slug = await uniqueSlug(ctx.coreDb, input.title);
    const [created] = await ctx.coreDb
      .insert(roadmapItems)
      .values({
        parentId,
        type,
        slug,
        title: input.title.trim(),
        summary: input.summary ?? null,
        detail: input.detail ?? null,
        status: input.status ?? "PLANNED",
        priority: input.priority ?? null,
        owner: input.owner ?? null,
        startDate: parseDate(input.startDate),
        dueDate: parseDate(input.dueDate),
        isPublic: input.isPublic ?? true,
        sortOrder: input.sortOrder ?? 0,
        tags: input.tags ?? [],
        metadata: input.metadata ?? {},
        updatedAt: now,
      })
      .returning();
    return created;
  }),

  deleteItem: roadmapEditorProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const deleted = await ctx.coreDb
      .delete(roadmapItems)
      .where(eq(roadmapItems.id, input.id))
      .returning({ id: roadmapItems.id });
    if (deleted.length === 0) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Elemento no encontrado." });
    }
    return { success: true };
  }),

  addNote: roadmapEditorProcedure.input(noteInput).mutation(async ({ ctx, input }) => {
    if (input.itemId) {
      const [item] = await ctx.coreDb
        .select({ id: roadmapItems.id })
        .from(roadmapItems)
        .where(eq(roadmapItems.id, input.itemId))
        .limit(1);
      if (!item) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "El elemento de la nota no existe.",
        });
      }
    }
    const [note] = await ctx.coreDb
      .insert(roadmapNotes)
      .values({
        itemId: input.itemId ?? null,
        body: input.body.trim(),
        visibility: input.visibility ?? "PRIVATE",
        author: ctx.user?.email ?? ctx.userId ?? "equipo",
        updateSlug: input.updateSlug?.trim() || null,
      })
      .returning();
    return note;
  }),

  deleteNote: roadmapEditorProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const deleted = await ctx.coreDb
      .delete(roadmapNotes)
      .where(eq(roadmapNotes.id, input.id))
      .returning({ id: roadmapNotes.id });
    if (deleted.length === 0) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Nota no encontrada." });
    }
    return { success: true };
  }),

  upsertEvent: roadmapEditorProcedure.input(eventInput).mutation(async ({ ctx, input }) => {
    const startsAt = parseDate(input.startsAt);
    if (!startsAt) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "La fecha de inicio es obligatoria." });
    }
    const values = {
      title: input.title.trim(),
      description: input.description ?? null,
      startsAt,
      endsAt: parseDate(input.endsAt),
      attendees: input.attendees ?? [],
      location: input.location ?? null,
      status: input.status ?? "PLANNED",
      updatedAt: new Date(),
    };
    if (input.id) {
      const [updated] = await ctx.coreDb
        .update(roadmapEvents)
        .set(values)
        .where(eq(roadmapEvents.id, input.id))
        .returning();
      if (!updated) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Evento no encontrado." });
      }
      return updated;
    }
    const [created] = await ctx.coreDb
      .insert(roadmapEvents)
      .values({
        ...values,
        createdBy: ctx.user?.email ?? ctx.userId ?? null,
      })
      .returning();
    return created;
  }),

  deleteEvent: roadmapEditorProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const deleted = await ctx.coreDb
      .delete(roadmapEvents)
      .where(eq(roadmapEvents.id, input.id))
      .returning({ id: roadmapEvents.id });
    if (deleted.length === 0) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Evento no encontrado." });
    }
    return { success: true };
  }),

  upsertMetric: roadmapEditorProcedure.input(metricInput).mutation(async ({ ctx, input }) => {
    const key = slugify(input.key || input.label);
    if (!key) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Métrica incompleta." });
    }
    const [clash] = await ctx.coreDb
      .select({ id: roadmapMetrics.id })
      .from(roadmapMetrics)
      .where(eq(roadmapMetrics.key, key))
      .limit(1);
    if (clash && clash.id !== input.id) {
      throw new TRPCError({ code: "CONFLICT", message: "Ya existe una métrica con esa clave." });
    }
    const values = {
      key,
      label: input.label.trim(),
      value: input.value ?? null,
      target: input.target ?? null,
      unit: input.unit ?? null,
      period: input.period ?? null,
      isPublic: input.isPublic ?? true,
      sortOrder: input.sortOrder ?? 0,
      updatedAt: new Date(),
    };
    if (input.id) {
      const [updated] = await ctx.coreDb
        .update(roadmapMetrics)
        .set(values)
        .where(eq(roadmapMetrics.id, input.id))
        .returning();
      if (!updated) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Métrica no encontrada." });
      }
      return updated;
    }
    const [created] = await ctx.coreDb.insert(roadmapMetrics).values(values).returning();
    return created;
  }),

  deleteMetric: roadmapEditorProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const deleted = await ctx.coreDb
      .delete(roadmapMetrics)
      .where(eq(roadmapMetrics.id, input.id))
      .returning({ id: roadmapMetrics.id });
    if (deleted.length === 0) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Métrica no encontrada." });
    }
    return { success: true };
  }),
});

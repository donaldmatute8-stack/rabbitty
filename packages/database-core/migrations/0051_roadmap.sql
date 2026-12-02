-- 0051 · Roadmap 2027 (landing pública + tablero privado)
--
-- Árbol workstream → milestone → task, bitácora, agenda interna y métricas.
-- `isPublic`/`visibility` separan lo que ve la landing de lo interno.
-- Aditiva e idempotente.

CREATE TABLE IF NOT EXISTS "roadmap_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "parentId" uuid REFERENCES "roadmap_items"("id") ON DELETE CASCADE,
  "type" text NOT NULL,
  "slug" text NOT NULL UNIQUE,
  "title" text NOT NULL,
  "summary" text,
  "detail" text,
  "status" text NOT NULL DEFAULT 'PLANNED',
  "priority" text,
  "owner" text,
  "startDate" timestamp,
  "dueDate" timestamp,
  "isPublic" boolean NOT NULL DEFAULT true,
  "sortOrder" integer NOT NULL DEFAULT 0,
  "tags" jsonb NOT NULL DEFAULT '[]',
  "metadata" jsonb NOT NULL DEFAULT '{}',
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "roadmap_items_parent_idx" ON "roadmap_items" ("parentId");
CREATE INDEX IF NOT EXISTS "roadmap_items_type_idx" ON "roadmap_items" ("type");
CREATE INDEX IF NOT EXISTS "roadmap_items_public_idx" ON "roadmap_items" ("isPublic");

CREATE TABLE IF NOT EXISTS "roadmap_notes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "itemId" uuid REFERENCES "roadmap_items"("id") ON DELETE CASCADE,
  "body" text NOT NULL,
  "visibility" text NOT NULL DEFAULT 'PRIVATE',
  "author" text,
  "updateSlug" text,
  "createdAt" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "roadmap_notes_item_idx" ON "roadmap_notes" ("itemId", "createdAt");
CREATE INDEX IF NOT EXISTS "roadmap_notes_visibility_idx" ON "roadmap_notes" ("visibility", "createdAt");

CREATE TABLE IF NOT EXISTS "roadmap_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "title" text NOT NULL,
  "description" text,
  "startsAt" timestamp NOT NULL,
  "endsAt" timestamp,
  "attendees" jsonb NOT NULL DEFAULT '[]',
  "location" text,
  "status" text NOT NULL DEFAULT 'PLANNED',
  "visibility" text NOT NULL DEFAULT 'PRIVATE',
  "createdBy" text,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "roadmap_events_starts_idx" ON "roadmap_events" ("startsAt");

CREATE TABLE IF NOT EXISTS "roadmap_metrics" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "key" text NOT NULL UNIQUE,
  "label" text NOT NULL,
  "value" text,
  "target" text,
  "unit" text,
  "period" text,
  "isPublic" boolean NOT NULL DEFAULT true,
  "sortOrder" integer NOT NULL DEFAULT 0,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "roadmap_metrics_public_idx" ON "roadmap_metrics" ("isPublic", "sortOrder");

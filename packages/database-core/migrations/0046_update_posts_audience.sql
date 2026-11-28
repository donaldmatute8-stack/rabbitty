-- 0046 · Audiencia de las novedades
--
-- GENERAL | BUSINESS | RABBITTER. Las páginas públicas muestran GENERAL; el
-- admin muestra BUSINESS; la app puede mostrar RABBITTER. Aditiva.

ALTER TABLE "updatePosts"
  ADD COLUMN IF NOT EXISTS "audience" text NOT NULL DEFAULT 'GENERAL';

CREATE INDEX IF NOT EXISTS "update_posts_audience_idx"
  ON "updatePosts" ("audience", "status", "publishedAt" DESC);

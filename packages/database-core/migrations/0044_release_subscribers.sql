-- 0044 · Suscriptores de novedades / releases
--
-- Cualquier persona (aunque no tenga cuenta) puede dejar su email en /updates.
-- Doble opt-in: PENDING → CONFIRMED con token; baja con token independiente.
-- Se usa para avisar de nuevas versiones del APK, App Store y novedades.
--
-- Aditiva e idempotente.

CREATE TABLE IF NOT EXISTS "release_subscribers" (
  "id"               text PRIMARY KEY,
  "email"            text NOT NULL,
  "locale"           text NOT NULL DEFAULT 'es',
  "source"           text,
  "userId"           text,
  -- PENDING | CONFIRMED | UNSUBSCRIBED
  "status"           text NOT NULL DEFAULT 'PENDING',
  "confirmToken"     text NOT NULL,
  "unsubscribeToken" text NOT NULL,
  "createdAt"        timestamp DEFAULT now(),
  "confirmedAt"      timestamp,
  "unsubscribedAt"   timestamp,
  "lastNotifiedAt"   timestamp
);

CREATE UNIQUE INDEX IF NOT EXISTS "release_subscribers_email_uidx"
  ON "release_subscribers" (lower("email"));

CREATE UNIQUE INDEX IF NOT EXISTS "release_subscribers_confirm_uidx"
  ON "release_subscribers" ("confirmToken");

CREATE UNIQUE INDEX IF NOT EXISTS "release_subscribers_unsub_uidx"
  ON "release_subscribers" ("unsubscribeToken");

CREATE INDEX IF NOT EXISTS "release_subscribers_status_idx"
  ON "release_subscribers" ("status", "createdAt");

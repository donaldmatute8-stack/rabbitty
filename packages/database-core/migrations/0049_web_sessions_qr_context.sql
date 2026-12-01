-- 0049 · Contexto del QR de acceso (anti-phishing)
--
-- Guarda en la sesión el origen/audiencia que la generó. El teléfono muestra
-- ese valor desde el servidor, no desde el query string. Además permite
-- limitar la generación por IP y separar admin de impresos.
--
-- Aditiva e idempotente.

ALTER TABLE "webSessions" ADD COLUMN IF NOT EXISTS "audience" text;
ALTER TABLE "webSessions" ADD COLUMN IF NOT EXISTS "origin" text;
ALTER TABLE "webSessions" ADD COLUMN IF NOT EXISTS "ipAddress" text;
ALTER TABLE "webSessions" ADD COLUMN IF NOT EXISTS "userAgent" text;

CREATE INDEX IF NOT EXISTS "webSessions_ip_created_idx"
  ON "webSessions" ("ipAddress", "createdAt");

CREATE INDEX IF NOT EXISTS "webSessions_expires_idx"
  ON "webSessions" ("expiresAt");

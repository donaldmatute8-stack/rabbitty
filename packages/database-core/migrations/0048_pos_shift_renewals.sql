-- 0048 · Renovación de turno POS por el propietario
--
-- Dos tablas aditivas:
--  · pos_shift_renewals: evidencia del consentimiento (términos, IP, UA, horas,
--    turno, terminal, empleado, propietario).
--  · pos_shift_notices: idempotencia de avisos in-app/email por turno y fecha
--    de expiración (si el turno se renueva, la nueva fecha genera aviso nuevo).
--
-- No toca pos_operator_sessions ni pos_terminal_sessions.

CREATE TABLE IF NOT EXISTS "pos_shift_renewals" (
  "id"                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "sessionId"         uuid NOT NULL,
  "terminalId"        uuid NOT NULL,
  "businessId"        text,
  -- Sin FK: en producción `users.id` es text (heredado) y el esquema lo declara
  -- uuid. Todos los ids son UUID válidos; la evidencia no debe bloquear bajas.
  "ownerId"           uuid NOT NULL,
  "staffId"           text NOT NULL,
  "termsVersion"      text NOT NULL,
  "extensionHours"    integer NOT NULL,
  "previousExpiresAt" timestamp,
  "newExpiresAt"      timestamp NOT NULL,
  "source"            text NOT NULL DEFAULT 'admin',
  "ipAddress"         text,
  "userAgent"         text,
  "acceptedAt"        timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "pos_shift_renewals_session_idx"
  ON "pos_shift_renewals" ("sessionId");

CREATE INDEX IF NOT EXISTS "pos_shift_renewals_owner_idx"
  ON "pos_shift_renewals" ("ownerId", "acceptedAt");

CREATE TABLE IF NOT EXISTS "pos_shift_notices" (
  "id"        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "sessionId" uuid NOT NULL,
  "kind"      text NOT NULL,
  "channel"   text NOT NULL,
  "dedupeKey" text NOT NULL UNIQUE,
  "sentAt"    timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "pos_shift_notices_session_idx"
  ON "pos_shift_notices" ("sessionId", "sentAt");

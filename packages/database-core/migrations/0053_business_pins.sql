-- 0053 · PIN de canjes por negocio (ADR-CORE-012)
--
-- Permite validar un canje en el mostrador con un PIN corto, sin depender de la
-- sesión del dueño. Hash con salt; nunca se guarda el PIN en claro.
-- Aditiva e idempotente.

CREATE TABLE IF NOT EXISTS "business_pins" (
  "businessId" text PRIMARY KEY,
  "pinHash" text NOT NULL,
  "updatedBy" text,
  "updatedAt" timestamp DEFAULT now()
);

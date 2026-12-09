-- 0052 · Capacidades por negocio (ADR-CORE-012)
--
-- Permite que un afiliado use solo lo que necesita: puntos, cobro con Bunz,
-- Rabbitty Pay, ofertas, canjes, membresías o reservas. `{}` = defaults del
-- modelo (POS/LITE). Aditiva e idempotente.

ALTER TABLE "ownedBusinesses"
  ADD COLUMN IF NOT EXISTS "capabilities" jsonb NOT NULL DEFAULT '{}'::jsonb;

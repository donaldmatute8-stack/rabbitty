-- 0056 · updatedAt en service_staff
--
-- El esquema espera `updatedAt` (timestamps compartidos) y 0054/0055 solo
-- crearon `createdAt`; el schema-guard detuvo el deploy. Aditiva e idempotente.

ALTER TABLE "service_staff"
  ADD COLUMN IF NOT EXISTS "updatedAt" timestamp DEFAULT now();

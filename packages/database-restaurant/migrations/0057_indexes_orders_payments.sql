-- 0057 · Índices faltantes para consultas frecuentes
--
-- Medido el 2026-12-10: order_items y payments no tenían índice por orderId y
-- acumulaban decenas de miles de seq scans. auditEntries solo tenía PK.
-- Aditiva e idempotente.

CREATE INDEX IF NOT EXISTS "order_items_order_idx" ON "order_items" ("orderId");
CREATE INDEX IF NOT EXISTS "payments_order_idx" ON "payments" ("orderId");
CREATE INDEX IF NOT EXISTS "auditEntries_created_idx" ON "auditEntries" ("createdAt" DESC);

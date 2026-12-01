-- 0050 · Código corto de emparejamiento además del QR
--
-- El admin emite un código de 6 dígitos junto al QR; la app lo teclea cuando
-- no puede escanear. Solo se guarda el HMAC (PAIRING_CODE_SECRET compartido),
-- expira con la sesión y se limpia al reclamarla.
--
-- Aditiva e idempotente.

ALTER TABLE "webSessions" ADD COLUMN IF NOT EXISTS "pairingCodeHash" text;

CREATE INDEX IF NOT EXISTS "webSessions_pairing_hash_idx"
  ON "webSessions" ("pairingCodeHash");

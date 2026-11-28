-- 0043 · URL de App Store para releases iOS
--
-- iOS ya está en distribución (App Store); /updates no debe decir TestFlight.
-- Se guarda la URL pública de la App Store por release. Aditiva e idempotente.

ALTER TABLE "app_releases"
  ADD COLUMN IF NOT EXISTS "appStoreUrl" text;

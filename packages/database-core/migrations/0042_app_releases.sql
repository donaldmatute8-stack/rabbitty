-- 0042 · Releases de la app (Android APK / iOS TestFlight)
--
-- Por qué: /updates ya publica noticias, pero los instaladores y las versiones
-- vivían fuera de la base (o en un README). Con esta tabla la landing puede
-- mostrar la última versión sin recompilar ni desplegar.
--
-- Aditiva e idempotente.

CREATE TABLE IF NOT EXISTS "app_releases" (
  "id"             text PRIMARY KEY,
  -- android | ios
  "platform"       text NOT NULL,
  "version"        text NOT NULL,
  "build"          integer,
  "notes"          text,
  -- Android: objeto en el bucket de respaldos (prefijo releases/)
  "s3Key"          text,
  "fileSize"       bigint,
  -- iOS: Public Link de TestFlight/App Store
  "testflightUrl"  text,
  -- PUBLISHED | DRAFT
  "status"         text NOT NULL DEFAULT 'PUBLISHED',
  "publishedAt"    timestamp NOT NULL DEFAULT now(),
  "createdAt"      timestamp DEFAULT now(),
  "updatedAt"      timestamp DEFAULT now(),
  CONSTRAINT "app_releases_platform_valido" CHECK ("platform" IN ('android', 'ios'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "app_releases_platform_version_build_uidx"
  ON "app_releases" ("platform", "version", COALESCE("build", 0));

CREATE INDEX IF NOT EXISTS "app_releases_platform_status_idx"
  ON "app_releases" ("platform", "status", "publishedAt" DESC);

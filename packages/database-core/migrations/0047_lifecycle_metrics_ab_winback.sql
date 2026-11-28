-- 0047 · Métricas, A/B y winback del ciclo de vida
--
-- Aditiva e idempotente.

ALTER TABLE "lifecycle_steps"
  ADD COLUMN IF NOT EXISTS "emailSubject" text,
  ADD COLUMN IF NOT EXISTS "emailSubjectB" text,
  ADD COLUMN IF NOT EXISTS "offsetHoursB" integer,
  ADD COLUMN IF NOT EXISTS "abSplit" integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "transactionalEmail" boolean NOT NULL DEFAULT false;

ALTER TABLE "lifecycle_runs"
  ADD COLUMN IF NOT EXISTS "variant" text NOT NULL DEFAULT 'A',
  ADD COLUMN IF NOT EXISTS "openedAt" timestamp,
  ADD COLUMN IF NOT EXISTS "clickedAt" timestamp,
  ADD COLUMN IF NOT EXISTS "unsubscribedAt" timestamp,
  ADD COLUMN IF NOT EXISTS "unsubscribeToken" text;

CREATE UNIQUE INDEX IF NOT EXISTS "lifecycle_runs_unsub_token_uidx"
  ON "lifecycle_runs" ("unsubscribeToken");

CREATE INDEX IF NOT EXISTS "lifecycle_runs_variant_idx"
  ON "lifecycle_runs" ("variant", "createdAt" DESC);

-- Bienvenida transaccional: sale aunque el usuario no haya activado marketing.
UPDATE "lifecycle_steps"
   SET "transactionalEmail" = true,
       "emailSubject" = COALESCE("emailSubject", "title")
 WHERE "id" IN ('lcs_rb_0','lcs_bz_0');

-- Winback para usuarios históricos inactivos (no negocio propio).
INSERT INTO "lifecycle_journeys" ("id","key","name","description","audience","entryEvent","active")
VALUES ('lcj_rabbitter_winback','rabbitter_winback','Winback Rabbitter','Recupera usuarios históricos inactivos (30+ días).','RABBITTER','WINBACK',true)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "lifecycle_steps" ("id","journeyId","key","sortOrder","offsetHours","category","title","message","route","ctaLabel","active","transactionalEmail","emailSubject")
VALUES
  ('lcs_wb_0','lcj_rabbitter_winback','comeback',0,0,'WINBACK','Hace tiempo no te vemos','Hay lugares nuevos y Bunz esperando por ti. Vuelve a Rabbitty y descubre lo que cambió.','/updates','Ver lo nuevo',true,false,'Hace tiempo no te vemos'),
  ('lcs_wb_1','lcj_rabbitter_winback','new_offers',1,72,'WINBACK','Nuevas ofertas cerca de ti','Cada semana hay ofertas para canjear con Bunz. Revisa las que están cerca de tu ubicación.','/updates','Ver ofertas',true,false,'Nuevas ofertas cerca de ti'),
  ('lcs_wb_2','lcj_rabbitter_winback','referral',2,168,'WINBACK','Invita a un amigo y ganen juntos','Tu código de invitación sigue activo. Compártelo y ambos ganan Bunz.','/referral','Invitar',true,false,'Invita a un amigo y ganen juntos'),
  ('lcs_wb_3','lcj_rabbitter_winback','last_call',3,720,'WINBACK','Tu última invitación','Si ya no quieres recibir avisos, puedes desactivarlos en Configuración. Si vuelves, aquí estaremos.','/settings','Gestionar avisos',true,false,'Tu última invitación')
ON CONFLICT ("journeyId", "key") DO NOTHING;

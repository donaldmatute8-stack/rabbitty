-- 0045 · Motor de ciclo de vida (onboarding, producto, marketing, retención)
--
-- Un "journey" tiene pasos con offset desde la entrada del usuario
-- (SIGNUP para Rabbitters, BUSINESS_APPROVED para negocios). El worker crea
-- `lifecycle_runs` y encola en `notifications_outbox` (in-app + push + email
-- si el usuario activó correo). La dedupe es por (journey, step, user).
--
-- Aditiva e idempotente.

CREATE TABLE IF NOT EXISTS "lifecycle_journeys" (
  "id"          text PRIMARY KEY,
  "key"         text NOT NULL UNIQUE,
  "name"        text NOT NULL,
  "description" text,
  -- RABBITTER | BUSINESS | ALL
  "audience"    text NOT NULL DEFAULT 'RABBITTER',
  -- SIGNUP | BUSINESS_APPROVED
  "entryEvent"  text NOT NULL DEFAULT 'SIGNUP',
  "active"      boolean NOT NULL DEFAULT true,
  "createdAt"   timestamp DEFAULT now(),
  "updatedAt"   timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "lifecycle_steps" (
  "id"          text PRIMARY KEY,
  "journeyId"   text NOT NULL REFERENCES "lifecycle_journeys"("id") ON DELETE CASCADE,
  "key"         text NOT NULL,
  "sortOrder"   integer NOT NULL DEFAULT 0,
  -- horas desde la entrada
  "offsetHours" integer NOT NULL DEFAULT 0,
  -- ONBOARDING | PRODUCT | MARKETING | RETENTION | WINBACK
  "category"    text NOT NULL DEFAULT 'PRODUCT',
  "title"       text NOT NULL,
  "message"     text NOT NULL,
  "route"       text,
  "ctaLabel"    text,
  "active"      boolean NOT NULL DEFAULT true,
  "createdAt"   timestamp DEFAULT now(),
  "updatedAt"   timestamp DEFAULT now(),
  UNIQUE ("journeyId", "key")
);

CREATE TABLE IF NOT EXISTS "lifecycle_runs" (
  "id"          text PRIMARY KEY,
  "userId"      text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "journeyId"   text NOT NULL,
  "stepId"      text NOT NULL,
  -- SENT | SKIPPED | FAILED
  "status"      text NOT NULL DEFAULT 'SENT',
  "channel"     text NOT NULL DEFAULT 'all',
  "scheduledAt" timestamp NOT NULL,
  "sentAt"      timestamp,
  "reason"      text,
  "dedupeKey"   text NOT NULL UNIQUE,
  "createdAt"   timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "lifecycle_runs_user_idx" ON "lifecycle_runs" ("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "lifecycle_runs_status_idx" ON "lifecycle_runs" ("status", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "lifecycle_steps_journey_idx" ON "lifecycle_steps" ("journeyId", "sortOrder");

-- ── Journeys base ──────────────────────────────────────────────────────────
INSERT INTO "lifecycle_journeys" ("id", "key", "name", "description", "audience", "entryEvent", "active")
VALUES
  ('lcj_rabbitter_new', 'rabbitter_new', 'Bienvenida Rabbitter', 'Onboarding, activación y retención del consumidor.', 'RABBITTER', 'SIGNUP', true),
  ('lcj_business_new', 'business_new', 'Alta de negocio', 'Onboarding del comercio: perfil, ofertas, caja y canjes.', 'BUSINESS', 'BUSINESS_APPROVED', true)
ON CONFLICT ("key") DO NOTHING;

-- ── Rabbitter · 8 pasos / 90 días ──────────────────────────────────────────
INSERT INTO "lifecycle_steps" ("id","journeyId","key","sortOrder","offsetHours","category","title","message","route","ctaLabel","active")
VALUES
  ('lcs_rb_0','lcj_rabbitter_new','welcome',0,0,'ONBOARDING','¡Bienvenido a Rabbitty!','Tu cuenta ya está lista. Descubre cómo ganar Bunz en cada consumo y canjearlos en lugares reales.','/','Abrir Rabbitty',true),
  ('lcs_rb_1','lcj_rabbitter_new','first_map',1,24,'ONBOARDING','Tu primer Bunz está cerca','Abre el mapa y encuentra un lugar cerca de ti. Muestra tu Rabbitty Code al pagar y empieza a acumular.','/','Ver el mapa',true),
  ('lcs_rb_2','lcj_rabbitter_new','profile',2,72,'PRODUCT','Completa tu perfil','Agrega tu nombre y foto para que los negocios te reconozcan y tus Bunz viajen contigo.','/profile','Completar perfil',true),
  ('lcs_rb_3','lcj_rabbitter_new','offers_week',3,168,'MARKETING','Ofertas cerca de ti','Cada semana hay nuevas ofertas para canjear con Bunz. Revisa las que están cerca de ti.','/updates','Ver novedades',true),
  ('lcs_rb_4','lcj_rabbitter_new','how_redeem',4,336,'PRODUCT','Así se canjea un Bunz','Elige una oferta, genera tu código y muéstralo en el local. Si el código vence, tus Bunz se devuelven.','/','Aprender a canjear',true),
  ('lcs_rb_5','lcj_rabbitter_new','referral',5,720,'MARKETING','Invita y gana con tus amigos','Comparte tu código de invitación. Cuando tu amigo empiece a ganar Bunz, tú también ganas.','/referral','Invitar amigos',true),
  ('lcs_rb_6','lcj_rabbitter_new','memberships',6,1440,'PRODUCT','Membresías Rabbitty','Descubre planes de negocios con beneficios y Bunz extra para tus visitas frecuentes.','/memberships','Ver membresías',true),
  ('lcs_rb_7','lcj_rabbitter_new','winback',7,2160,'RETENTION','Te extrañamos en Rabbitty','Hay lugares nuevos y ofertas esperando por ti. Vuelve y sigue acumulando Bunz.','/updates','Ver lo nuevo',true)
ON CONFLICT ("journeyId", "key") DO NOTHING;

-- ── Negocio · 7 pasos / 60 días ────────────────────────────────────────────
INSERT INTO "lifecycle_steps" ("id","journeyId","key","sortOrder","offsetHours","category","title","message","route","ctaLabel","active")
VALUES
  ('lcs_bz_0','lcj_business_new','welcome',0,0,'ONBOARDING','Tu negocio ya está en Rabbitty','Tu cuenta fue aprobada. Configura tu perfil para que los Rabbitters te encuentren.','/business','Abrir mi negocio',true),
  ('lcs_bz_1','lcj_business_new','profile',1,24,'PRODUCT','Completa tu perfil de negocio','Agrega logo, fotos y horarios. Un perfil completo recibe más visitas y canjes.','/business','Completar perfil',true),
  ('lcs_bz_2','lcj_business_new','first_offer',2,72,'PRODUCT','Publica tu primera oferta','Crea una oferta con stock y precio en Bunz. Solo se muestra si tienes respaldo suficiente.','/business/offers','Crear oferta',true),
  ('lcs_bz_3','lcj_business_new','first_shift',3,168,'PRODUCT','Abre tu primera caja','Registra una caja y abre turno con el PIN del cajero para cobrar y validar canjes.','/pos','Abrir caja',true),
  ('lcs_bz_4','lcj_business_new','validate',4,336,'PRODUCT','Valida tu primer canje','Cuando un Rabbitter canjee, ingresa su código en el local. Si no lo usa a tiempo, se devuelve.','/business/scan','Validar canje',true),
  ('lcs_bz_5','lcj_business_new','metrics',5,720,'MARKETING','Revisa cómo va tu negocio','Mira tus canjes, respaldo y actividad. Ajusta ofertas y stock con datos reales.','/business','Ver mi negocio',true),
  ('lcs_bz_6','lcj_business_new','news',6,1440,'RETENTION','Novedades para tu negocio','POS, ofertas y herramientas nuevas. Entra a Novedades para ver lo último.','/updates','Ver novedades',true)
ON CONFLICT ("journeyId", "key") DO NOTHING;

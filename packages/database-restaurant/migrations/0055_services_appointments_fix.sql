-- 0055 · Corrección idempotente de servicios y citas
--
-- 0054 declaró `staffId` como uuid contra staff.id (text) y abortó a medias:
-- services quedó creada y appointments no. Este archivo recrea lo que falte con
-- los tipos correctos. Es idempotente y seguro de re-ejecutar.
--
-- Salones, barberías, spa, consultorios: catálogo de servicios, qué empleado
-- puede darlo y la cita (con seña opcional). No reemplaza `reservations`
-- (mesas). Aditiva e idempotente.

CREATE TABLE IF NOT EXISTS "services" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "businessId" text NOT NULL,
  "branchId" text,
  "name" text NOT NULL,
  "description" text,
  "durationMinutes" integer NOT NULL DEFAULT 30,
  "bufferMinutes" integer NOT NULL DEFAULT 0,
  "price" real NOT NULL DEFAULT 0,
  "depositCents" integer NOT NULL DEFAULT 0,
  "isActive" boolean NOT NULL DEFAULT true,
  "sortOrder" integer NOT NULL DEFAULT 0,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "services_business_idx" ON "services" ("businessId", "isActive");

CREATE TABLE IF NOT EXISTS "service_staff" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "serviceId" uuid NOT NULL REFERENCES "services"("id") ON DELETE CASCADE,
  "staffId" text NOT NULL REFERENCES "staff"("id") ON DELETE CASCADE,
  "createdAt" timestamp DEFAULT now(),
  UNIQUE ("serviceId", "staffId")
);

CREATE TABLE IF NOT EXISTS "appointments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "businessId" text NOT NULL,
  "branchId" text,
  "serviceId" uuid NOT NULL REFERENCES "services"("id"),
  "staffId" text REFERENCES "staff"("id"),
  "customerId" text,
  "customerName" text NOT NULL,
  "customerPhone" text,
  "customerEmail" text,
  "startsAt" timestamp NOT NULL,
  "endsAt" timestamp NOT NULL,
  "status" text NOT NULL DEFAULT 'PENDING',
  "price" real NOT NULL DEFAULT 0,
  "depositCents" integer NOT NULL DEFAULT 0,
  "paymentStatus" text NOT NULL DEFAULT 'NONE',
  "paymentId" text,
  "reminderSentAt" timestamp,
  "notes" text,
  "idempotencyKey" text UNIQUE,
  "createdBy" text,
  "createdAt" timestamp DEFAULT now(),
  "updatedAt" timestamp DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "appointments_business_start_idx" ON "appointments" ("businessId", "startsAt");
CREATE INDEX IF NOT EXISTS "appointments_staff_start_idx" ON "appointments" ("staffId", "startsAt");

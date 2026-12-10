import { and, eq, gt, isNull, lt, ne } from "drizzle-orm";
import { getCoreDb, getRestaurantDb } from "../db";
import { ownedBusinesses } from "@rabbitty/database-core/schema";
import {
  appointments,
  branches,
  restaurants,
  services,
  staff,
} from "@rabbitty/database-restaurant/schema";
import { buildSlots, zonedDate } from "./appointmentSlots";

/**
 * ── Citas (servicios) ───────────────────────────────────────────────────────
 *
 * Módulo general para nichos de agenda (salón, barbería, spa, consultorio).
 * No usa `reservations` (mesas): servicios, empleado y cita son entidades
 * propias.
 */

const WEEKDAY: Record<string, number> = {
  Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7,
};

function parseDays(raw: unknown): number[] {
  try {
    const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(arr) ? arr.map(Number).filter((n) => n >= 1 && n <= 7) : [];
  } catch {
    return [];
  }
}

function weekdayInZone(date: Date, timeZone: string): number {
  const short = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(date);
  return WEEKDAY[short] ?? 0;
}

export type ServiceSlotsResult =
  | { ok: true; slots: Array<{ startsAt: Date; endsAt: Date }> }
  | { ok: false; code: string; error: string };

export async function getServiceSlots(input: {
  businessId: string;
  serviceId: string;
  date: string; // YYYY-MM-DD
  staffId?: string | null;
}): Promise<ServiceSlotsResult> {
  const coreDb = getCoreDb();
  const db = getRestaurantDb();

  const [service] = await db
    .select()
    .from(services)
    .where(and(eq(services.id, input.serviceId), eq(services.businessId, input.businessId)))
    .limit(1);
  if (!service || service.isActive === false) {
    return { ok: false, code: "NO_SERVICE", error: "Servicio no encontrado." };
  }

  const [biz] = await coreDb
    .select({
      activeDays: ownedBusinesses.activeDays,
      startTime: ownedBusinesses.startTime,
      endTime: ownedBusinesses.endTime,
      timezone: ownedBusinesses.timezone,
    })
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, input.businessId))
    .limit(1);
  if (!biz) return { ok: false, code: "NO_BUSINESS", error: "Negocio no encontrado." };

  const tz = biz.timezone || "America/Mexico_City";
  const activeDays = parseDays(biz.activeDays);
  const dayStart = zonedDate(input.date, biz.startTime || "09:00", tz);
  const dayEnd = zonedDate(input.date, biz.endTime || "20:00", tz);
  const weekday = weekdayInZone(dayStart, tz);
  if (activeDays.length > 0 && !activeDays.includes(weekday)) {
    return { ok: true, slots: [] };
  }

  const busy = await db
    .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.businessId, input.businessId),
        ne(appointments.status, "CANCELLED"),
        lt(appointments.startsAt, dayEnd),
        gt(appointments.endsAt, dayStart),
        input.staffId ? eq(appointments.staffId, input.staffId) : undefined,
      ),
    );

  return {
    ok: true,
    slots: buildSlots({
      dayStart,
      dayEnd,
      durationMinutes: Number(service.durationMinutes || 30),
      bufferMinutes: Number(service.bufferMinutes || 0),
      busy,
    }),
  };
}

export type CreateAppointmentResult =
  | { ok: true; appointmentId: string; startsAt: Date; endsAt: Date; idempotent?: boolean }
  | { ok: false; code: string; error: string };

export async function createAppointment(input: {
  businessId: string;
  serviceId: string;
  staffId?: string | null;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  startsAt: Date;
  notes?: string | null;
  idempotencyKey?: string | null;
  createdBy?: string | null;
}): Promise<CreateAppointmentResult> {
  const db = getRestaurantDb();

  const [service] = await db
    .select()
    .from(services)
    .where(and(eq(services.id, input.serviceId), eq(services.businessId, input.businessId)))
    .limit(1);
  if (!service || service.isActive === false) {
    return { ok: false, code: "NO_SERVICE", error: "Servicio no encontrado." };
  }
  if (!(input.customerName || "").trim()) {
    return { ok: false, code: "NO_NAME", error: "Falta el nombre del cliente." };
  }
  if (Number.isNaN(input.startsAt.getTime())) {
    return { ok: false, code: "BAD_DATE", error: "Fecha inválida." };
  }
  if (input.startsAt.getTime() < Date.now() - 60_000) {
    return { ok: false, code: "PAST_DATE", error: "Elige una fecha futura." };
  }

  const key = input.idempotencyKey
    ? `appt_${input.businessId}_${String(input.idempotencyKey).slice(0, 80)}`
    : null;
  if (key) {
    const [prior] = await db
      .select({ id: appointments.id, startsAt: appointments.startsAt, endsAt: appointments.endsAt })
      .from(appointments)
      .where(eq(appointments.idempotencyKey, key))
      .limit(1);
    if (prior?.id) {
      return { ok: true, appointmentId: prior.id, startsAt: prior.startsAt, endsAt: prior.endsAt, idempotent: true };
    }
  }

  // Empleado (si viene) debe pertenecer a una sucursal del negocio.
  if (input.staffId) {
    const [row] = await db
      .select({ id: staff.id })
      .from(staff)
      .innerJoin(branches, eq(branches.id, staff.branchId))
      .innerJoin(restaurants, eq(restaurants.id, branches.restaurantId))
      .where(and(eq(staff.id, input.staffId), eq(restaurants.businessId, input.businessId)))
      .limit(1);
    if (!row) return { ok: false, code: "NO_STAFF", error: "El empleado no es de este negocio." };
  }

  const endsAt = new Date(
    input.startsAt.getTime() +
      (Number(service.durationMinutes || 30) + Number(service.bufferMinutes || 0)) * 60_000,
  );

  const created = await db.transaction(async (tx: any) => {
    const overlapping = await tx
      .select({ id: appointments.id })
      .from(appointments)
      .where(
        and(
          eq(appointments.businessId, input.businessId),
          ne(appointments.status, "CANCELLED"),
          lt(appointments.startsAt, endsAt),
          gt(appointments.endsAt, input.startsAt),
          input.staffId ? eq(appointments.staffId, input.staffId) : undefined,
        ),
      )
      .limit(1);
    if (overlapping.length > 0) return { kind: "busy" as const };

    const [row] = await tx
      .insert(appointments)
      .values({
        businessId: input.businessId,
        serviceId: input.serviceId,
        staffId: input.staffId ?? null,
        customerId: input.customerId ?? null,
        customerName: input.customerName.trim().slice(0, 120),
        customerPhone: input.customerPhone?.trim().slice(0, 40) ?? null,
        customerEmail: input.customerEmail?.trim().toLowerCase().slice(0, 160) ?? null,
        startsAt: input.startsAt,
        endsAt,
        status: "PENDING",
        price: Number(service.price || 0),
        depositCents: Number(service.depositCents || 0),
        notes: input.notes?.slice(0, 500) ?? null,
        idempotencyKey: key,
        createdBy: input.createdBy ?? null,
      })
      .returning({ id: appointments.id });
    return { kind: "ok" as const, id: row?.id as string };
  });

  if (created.kind === "busy") {
    return { ok: false, code: "SLOT_TAKEN", error: "Ese horario acaba de ocuparse. Elige otro." };
  }
  return { ok: true, appointmentId: created.id, startsAt: input.startsAt, endsAt };
}

/** Citas del día (o rango) para la agenda del portal. */
export async function listAppointments(input: {
  businessId: string;
  date: string; // YYYY-MM-DD
}) {
  const coreDb = getCoreDb();
  const db = getRestaurantDb();

  const [biz] = await coreDb
    .select({ timezone: ownedBusinesses.timezone })
    .from(ownedBusinesses)
    .where(eq(ownedBusinesses.id, input.businessId))
    .limit(1);
  const tz = biz?.timezone || "America/Mexico_City";
  const dayStart = zonedDate(input.date, "00:00", tz);
  const dayEnd = zonedDate(input.date, "23:59", tz);

  return db
    .select({
      id: appointments.id,
      startsAt: appointments.startsAt,
      endsAt: appointments.endsAt,
      status: appointments.status,
      customerName: appointments.customerName,
      customerPhone: appointments.customerPhone,
      customerEmail: appointments.customerEmail,
      price: appointments.price,
      depositCents: appointments.depositCents,
      paymentStatus: appointments.paymentStatus,
      notes: appointments.notes,
      serviceName: services.name,
      serviceId: services.id,
      staffName: staff.name,
      staffId: staff.id,
    })
    .from(appointments)
    .leftJoin(services, eq(services.id, appointments.serviceId))
    .leftJoin(staff, eq(staff.id, appointments.staffId))
    .where(
      and(
        eq(appointments.businessId, input.businessId),
        gt(appointments.endsAt, dayStart),
        lt(appointments.startsAt, dayEnd),
      ),
    )
    .orderBy(appointments.startsAt);
}

export type AppointmentStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

export async function updateAppointmentStatus(input: {
  businessId: string;
  id: string;
  status: AppointmentStatus;
}) {
  const db = getRestaurantDb();
  const [row] = await db
    .update(appointments)
    .set({ status: input.status, updatedAt: new Date() })
    .where(and(eq(appointments.id, input.id), eq(appointments.businessId, input.businessId)))
    .returning({
      id: appointments.id,
      status: appointments.status,
      customerId: appointments.customerId,
      customerName: appointments.customerName,
      startsAt: appointments.startsAt,
    });
  return row ?? null;
}

/** Citas en la próxima ventana que aún no recibieron recordatorio. */
export async function pendingReminders(input: {
  from: Date;
  to: Date;
  limit?: number;
}) {
  const db = getRestaurantDb();
  return db
    .select({
      id: appointments.id,
      businessId: appointments.businessId,
      customerId: appointments.customerId,
      customerName: appointments.customerName,
      customerEmail: appointments.customerEmail,
      startsAt: appointments.startsAt,
      price: appointments.price,
      serviceName: services.name,
    })
    .from(appointments)
    .leftJoin(services, eq(services.id, appointments.serviceId))
    .where(
      and(
        gt(appointments.startsAt, input.from),
        lt(appointments.startsAt, input.to),
        ne(appointments.status, "CANCELLED"),
        ne(appointments.status, "COMPLETED"),
        isNull(appointments.reminderSentAt),
      ),
    )
    .limit(Math.min(200, Math.max(1, input.limit ?? 100)));
}

export async function markReminderSent(id: string) {
  const db = getRestaurantDb();
  await db
    .update(appointments)
    .set({ reminderSentAt: new Date() })
    .where(eq(appointments.id, id));
}

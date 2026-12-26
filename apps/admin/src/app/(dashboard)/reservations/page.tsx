"use client";

import { trpc } from "../../../lib/trpc-client";
import { useState, useMemo } from "react";
import { Calendar, Clock, Users, MapPin, ChevronLeft, ChevronRight } from "lucide-react";

type ReservationStatus = "pending" | "confirmed" | "cancelled" | "completed";

interface Reservation {
  id: string;
  customerName: string;
  customerPhone: string;
  guestCount: number;
  reservationDate: string;
  reservationTime: string;
  status: ReservationStatus;
  tableId?: string | null;
  notes?: string;
}

export default function ReservationsPage() {
  const [view, setView] = useState<"list" | "calendar">("calendar");
  const [currentDate, setCurrentDate] = useState(new Date());
  const { data: reservationRows } = trpc.reservations.list.useQuery({});

  const reservations = useMemo<Reservation[]>(() => {
    const fmtDate = (d: Date) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(d);
    const statusMap: Record<string, ReservationStatus> = {
      PENDING: "pending",
      CONFIRMED: "confirmed",
      CANCELLED: "cancelled",
      COMPLETED: "completed",
    };
    return (reservationRows ?? []).map((row) => {
      const dt = new Date(row.reservationTime);
      return {
        id: row.id,
        customerName: row.customerName || "Cliente",
        customerPhone: row.customerPhone ?? "",
        guestCount: row.partySize ?? 1,
        reservationDate: fmtDate(dt),
        reservationTime: dt.toLocaleTimeString("es-MX", {
          timeZone: "America/Mexico_City",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }),
        status: statusMap[row.status] ?? "pending",
        tableId: row.tableId,
        notes: row.notes ?? undefined,
      };
    });
  }, [reservationRows]);

  const daysInMonth = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const days = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();
    return { days, firstDay, year, month };
  }, [currentDate]);

  const navigation = (direction: "prev" | "next") => {
    const newDate = new Date(currentDate);
    newDate.setMonth(newDate.getMonth() + (direction === "next" ? 1 : -1));
    setCurrentDate(newDate);
  };

  const statusMeta: Record<ReservationStatus, { label: string; tone?: "amber" | "blue" | "emerald" | "red" }> = {
    pending: { label: "Pendiente", tone: "amber" },
    confirmed: { label: "Confirmada", tone: "blue" },
    cancelled: { label: "Cancelada", tone: "red" },
    completed: { label: "Completada", tone: "emerald" },
  };

  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
  const todayReservations = reservations.filter((r) => r.reservationDate === todayKey);
  const counts = {
    total: todayReservations.length,
    confirmed: todayReservations.filter((r) => r.status === "confirmed").length,
    pending: todayReservations.filter((r) => r.status === "pending").length,
    cancelled: todayReservations.filter((r) => r.status === "cancelled").length,
  };
  const avgGuests = reservations.length
    ? Math.round((reservations.reduce((sum, r) => sum + r.guestCount, 0) / reservations.length) * 10) / 10
    : 0;

  return (
    <div className="adm-page pb-10">
      {/* Header con estadísticas y filtros Lista / Calendario */}
      <section className="adm-hero rsv-hero">
        <div className="rsv-hero-top">
          <div>
            <span className="adm-eyebrow">
              <Calendar className="h-3.5 w-3.5" /> Operación
            </span>
            <h1>Reservaciones</h1>
            <p>Gestión de reservaciones de mesas y pedidos con cliente identificado.</p>
          </div>
          <div className="adm-tabs rsv-view-tabs" role="tablist" aria-label="Vista de reservaciones">
            <button
              type="button"
              role="tab"
              aria-selected={view === "list"}
              onClick={() => setView("list")}
              className={`adm-tab cursor-pointer ${view === "list" ? "is-active" : ""}`}
            >
              Lista
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "calendar"}
              onClick={() => setView("calendar")}
              className={`adm-tab cursor-pointer ${view === "calendar" ? "is-active" : ""}`}
            >
              Calendario
            </button>
          </div>
        </div>

        <div className="rsv-stats" aria-label="Estadísticas de reservas">
          <div className="adm-mini-stat">
            <span>Total hoy</span>
            <strong>{counts.total}</strong>
          </div>
          <div className="adm-mini-stat">
            <span>Confirmadas</span>
            <strong className="text-blue-400">{counts.confirmed}</strong>
          </div>
          <div className="adm-mini-stat">
            <span>Pendientes</span>
            <strong className="text-amber-400">{counts.pending}</strong>
          </div>
          <div className="adm-mini-stat">
            <span>Canceladas</span>
            <strong className="text-red-400">{counts.cancelled}</strong>
          </div>
        </div>
      </section>

      {view === "list" && (
        <section className="space-y-3">
          <div className="adm-card adm-card-pad">
            <div className="adm-card-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 className="adm-card-title">Reservas registradas ({reservations.length})</h2>
                <p className="adm-card-sub">Reservas reales de esta sucursal; el calendario muestra todas por fecha.</p>
              </div>
              {avgGuests > 0 && (
                <span className="adm-chip">
                  <Users className="h-3 w-3" /> {avgGuests} personas en promedio
                </span>
              )}
            </div>
          </div>

          {reservations.length === 0 ? (
            <div className="adm-card adm-empty">
              <Calendar className="h-7 w-7" />
              <p className="m-0 font-semibold" style={{ color: "var(--adm-text)" }}>No hay reservas registradas</p>
              <p className="m-0">Las reservas aparecerán aquí cuando se registren.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {reservations.map((res) => {
                const meta = statusMeta[res.status] ?? statusMeta.pending;
                return (
                  <article key={res.id} className="adm-card adm-card-pad">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="adm-avatar" aria-hidden>🎫</div>
                        <div className="min-w-0">
                          <p className="m-0 font-bold text-[13.5px] truncate" style={{ color: "var(--adm-text)" }}>{res.customerName || "Cliente"}</p>
                          <p className="m-0 text-[11.5px]" style={{ color: "var(--adm-text-3)" }}>+{res.customerPhone}</p>
                          <p className="m-0 text-[11px]" style={{ color: "var(--adm-text-3)" }}>
                            {res.tableId ? "Mesa asignada" : "Sin mesa asignada"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="adm-chip" data-tone={meta.tone}>{meta.label}</span>
                        <span className="text-[12px] font-bold" style={{ color: "var(--adm-text-2)" }}>{res.reservationTime}</span>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-4 border-t pt-3" style={{ borderColor: "var(--adm-border)" }}>
                      <span className="flex items-center gap-1.5 text-[12px]" style={{ color: "var(--adm-text-2)" }}>
                        <Users className="h-3.5 w-3.5" style={{ color: "var(--adm-text-3)" }} /> {res.guestCount} personas
                      </span>
                      <span className="flex items-center gap-1.5 text-[12px]" style={{ color: "var(--adm-text-2)" }}>
                        <Clock className="h-3.5 w-3.5" style={{ color: "var(--adm-text-3)" }} /> {res.reservationDate}
                      </span>
                    </div>
                    {res.notes && (
                      <p className="m-0 mt-2 text-[12px]" style={{ color: "var(--adm-text-2)" }}>
                        <span className="font-semibold" style={{ color: "var(--adm-text-3)" }}>Nota: </span>
                        {res.notes}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {view === "calendar" && (
        <section className="adm-card adm-card-pad rsv-calendar">
          <div className="rsv-cal-head">
            <h2>
              {currentDate
                .toLocaleDateString("es-MX", { month: "long", year: "numeric" })
                .replace(/^./, (c) => c.toUpperCase())}
            </h2>
            <div className="rsv-cal-nav">
              <button
                type="button"
                onClick={() => navigation("prev")}
                className="adm-topbar-icon"
                aria-label="Mes anterior"
                title="Mes anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(new Date())}
                className="adm-btn is-primary"
                style={{ height: 34, padding: "0 12px", fontSize: 12 }}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => navigation("next")}
                className="adm-topbar-icon"
                aria-label="Mes siguiente"
                title="Mes siguiente"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="rsv-weekdays" aria-hidden="true">
            {["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sa"].map((day) => (
              <div key={day}>{day}</div>
            ))}
          </div>

          <div className="rsv-grid">
            {Array.from({ length: daysInMonth.firstDay }).map((_, i) => (
              <div key={`empty-${i}`} className="rsv-day rsv-day-empty" aria-hidden="true" />
            ))}

            {Array.from({ length: daysInMonth.days }).map((_, i) => {
              const day = i + 1;
              const dayDate = new Date(daysInMonth.year, daysInMonth.month, day);
              const dayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(dayDate);
              const dayReservations = reservations.filter((r) => r.reservationDate === dayStr);
              const isToday = dayStr === new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());

              return (
                <div
                  key={day}
                  className={`rsv-day ${isToday ? "is-today" : ""}`}
                  title={dayReservations.length > 0 ? `${dayReservations.length} reserva(s)` : undefined}
                >
                  <div className="rsv-day-head">
                    <span>{day}</span>
                    {dayReservations.length > 0 && (
                      <span className="rsv-day-count">{dayReservations.length}</span>
                    )}
                  </div>
                  <div className="rsv-day-items">
                    {dayReservations.slice(0, 3).map((res) => (
                      <div key={res.id} className="rsv-chip">
                        <strong>{res.guestCount}</strong> pers · {res.reservationTime}
                      </div>
                    ))}
                    {dayReservations.length > 3 && (
                      <div className="rsv-more">+{dayReservations.length - 3} más</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

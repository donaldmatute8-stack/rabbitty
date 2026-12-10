'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CreditCard, RefreshCw } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

/**
 * Agenda de citas (día). Reutilizable por nicho de servicios.
 * Crear cita, cambiar estado y cobrar la seña con el cobro LITE.
 */

type Appointment = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  price: number;
  depositCents: number;
  paymentStatus: string;
  serviceName: string | null;
  staffName: string | null;
};

type Service = {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  depositCents: number;
  isActive: boolean;
};

const STATUS: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Pendiente', className: 'bg-amber-500/10 text-amber-700' },
  CONFIRMED: { label: 'Confirmada', className: 'bg-emerald-500/10 text-emerald-700' },
  CANCELLED: { label: 'Cancelada', className: 'bg-red-500/10 text-red-700' },
  COMPLETED: { label: 'Completada', className: 'bg-gray-200 text-gray-600' },
  NO_SHOW: { label: 'No llegó', className: 'bg-gray-200 text-gray-600' },
};

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function timeOf(value: string): string {
  try {
    return new Date(value).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

export default function BusinessAgendaPage() {
  const [date, setDate] = useState(todayKey);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const [form, setForm] = useState({
    serviceId: '',
    startsAt: '',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
  });

  const selectedService = useMemo(
    () => services.find((s) => s.id === form.serviceId) ?? null,
    [services, form.serviceId],
  );

  const load = useCallback(async (day: string) => {
    setLoading(true);
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const [agendaRes, servicesRes] = await Promise.all([
        fetch(`/api/business/agenda?date=${day}`, { headers: headers || undefined, cache: 'no-store' }),
        fetch('/api/business/services', { headers: headers || undefined, cache: 'no-store' }),
      ]);
      const agenda = await agendaRes.json().catch(() => null);
      const catalog = await servicesRes.json().catch(() => null);
      if (!agendaRes.ok || !agenda?.success) {
        setError(agenda?.error || 'No se pudo cargar la agenda.');
        return;
      }
      setAppointments(Array.isArray(agenda.appointments) ? agenda.appointments : []);
      setServices(Array.isArray(catalog?.services) ? catalog.services.filter((s: Service) => s.isActive) : []);
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(date);
  }, [load, date]);

  const create = async () => {
    if (saving) return;
    setError('');
    setMessage('');
    if (!form.serviceId || !form.startsAt || form.customerName.trim().length < 2) {
      setError('Elige servicio, fecha/hora y nombre del cliente.');
      return;
    }
    setSaving(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/appointments', {
        method: 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: form.serviceId,
          startsAt: new Date(form.startsAt).toISOString(),
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          customerEmail: form.customerEmail,
          idempotencyKey: `${form.serviceId}-${form.startsAt}-${form.customerName}`.slice(0, 100),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudo crear la cita.');
        return;
      }
      setMessage('Cita creada.');
      setForm({ serviceId: '', startsAt: '', customerName: '', customerPhone: '', customerEmail: '' });
      await load(date);
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (id: string, status: string) => {
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch(`/api/business/appointments/${id}`, {
        method: 'PATCH',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudo actualizar la cita.');
        return;
      }
      await load(date);
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    }
  };

  const chargeDeposit = async (appointment: Appointment) => {
    if (payingId) return;
    setError('');
    setMessage('');
    setPayingId(appointment.id);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/lite/charge', {
        method: 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Math.max(10, appointment.depositCents / 100),
          description: `Seña · ${appointment.serviceName ?? 'Cita'} · ${appointment.customerName}`,
          idempotencyKey: `deposit-${appointment.id}`,
          appointmentId: appointment.id,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudo generar el cobro de la seña.');
        return;
      }
      window.open(String(data.payUrl), '_blank', 'noopener');
      setMessage('Cobro de seña generado. Comparte el enlace con el cliente.');
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setPayingId(null);
    }
  };

  return (
    <div
      className="px-6 pb-6 max-w-2xl mx-auto w-full"
      style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 16px) + 24px)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Agenda</h1>
          <p className="mt-1 text-sm text-gray-500">Citas del día y cobro de seña.</p>
        </div>
        <button
          type="button"
          onClick={() => void load(date)}
          className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      <input
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value || todayKey())}
        className="mt-4 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-bold text-gray-800"
      />

      {error && (
        <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-700">
          {message}
        </p>
      )}

      <div className="mt-4 space-y-3 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
        <p className="text-[11px] font-black uppercase tracking-wider text-gray-500">Nueva cita</p>
        <select
          value={form.serviceId}
          onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
          className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm"
        >
          <option value="">Elige servicio…</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.durationMinutes} min · ${Number(s.price).toFixed(2)}
            </option>
          ))}
        </select>
        <input
          type="datetime-local"
          value={form.startsAt}
          onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
          className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            value={form.customerName}
            onChange={(e) => setForm({ ...form, customerName: e.target.value.slice(0, 120) })}
            placeholder="Cliente"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm"
          />
          <input
            value={form.customerPhone}
            onChange={(e) => setForm({ ...form, customerPhone: e.target.value.replace(/[^0-9+ ]/g, '').slice(0, 20) })}
            placeholder="Teléfono (opcional)"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm"
          />
        </div>
        <input
          value={form.customerEmail}
          onChange={(e) => setForm({ ...form, customerEmail: e.target.value.slice(0, 160) })}
          placeholder="Correo para recordatorio (opcional)"
          inputMode="email"
          className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm"
        />
        <button
          type="button"
          onClick={() => void create()}
          disabled={saving || !selectedService}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-black px-4 py-3 text-xs font-black text-white disabled:opacity-40"
        >
          <CalendarCheck className="h-4 w-4" />
          {saving ? 'Creando…' : 'Agendar cita'}
        </button>
      </div>

      {loading && appointments.length === 0 && <p className="mt-5 text-sm text-gray-500">Cargando…</p>}

      {!loading && appointments.length === 0 && (
        <div className="mt-6 rounded-3xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center">
          <CalendarCheck className="mx-auto h-8 w-8 text-gray-400" />
          <p className="mt-3 text-sm font-black text-gray-800">Sin citas para este día</p>
          <p className="mt-1 text-xs text-gray-500">Agenda la primera arriba.</p>
        </div>
      )}

      <ul className="mt-5 space-y-2">
        {appointments.map((appointment) => {
          const status = STATUS[appointment.status] ?? {
            label: appointment.status,
            className: 'bg-gray-200 text-gray-600',
          };
          return (
            <li key={appointment.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-black text-gray-900">
                    {timeOf(appointment.startsAt)} · {appointment.serviceName ?? 'Servicio'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    {appointment.customerName}
                    {appointment.staffName ? ` · ${appointment.staffName}` : ''} · $
                    {Number(appointment.price).toFixed(2)}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${status.className}`}>
                  {status.label}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-2">
                {appointment.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => void setStatus(appointment.id, 'CONFIRMED')}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[10px] font-black text-emerald-700"
                  >
                    Confirmar
                  </button>
                )}
                {appointment.status !== 'CANCELLED' && appointment.status !== 'COMPLETED' && (
                  <button
                    type="button"
                    onClick={() => void setStatus(appointment.id, 'CANCELLED')}
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[10px] font-black text-red-700"
                  >
                    Cancelar
                  </button>
                )}
                {appointment.status !== 'COMPLETED' && appointment.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => void setStatus(appointment.id, 'COMPLETED')}
                    className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-[10px] font-black text-gray-700"
                  >
                    Completar
                  </button>
                )}
                {appointment.depositCents > 0 && appointment.paymentStatus === 'NONE' && (
                  <button
                    type="button"
                    onClick={() => void chargeDeposit(appointment)}
                    disabled={payingId === appointment.id}
                    className="flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-[10px] font-black text-cyan-700 disabled:opacity-50"
                  >
                    <CreditCard className="h-3 w-3" />
                    {payingId === appointment.id ? 'Generando…' : `Cobrar seña $${(appointment.depositCents / 100).toFixed(2)}`}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

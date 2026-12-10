'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CalendarCheck, ChevronLeft, Loader2 } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

/**
 * Reserva pública de una cita (Rabbitter).
 * Servicios activos, fecha, slots reales y confirmación.
 */

type Service = {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: number;
};

type Slot = { startsAt: string; endsAt: string };

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function BookAppointmentPage() {
  const params = useParams<{ id: string }>();
  const businessId = String(params?.id ?? '');

  const [businessName, setBusinessName] = useState('');
  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState('');
  const [date, setDate] = useState(todayKey);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slot, setSlot] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ startsAt: string } | null>(null);

  const selected = useMemo(
    () => services.find((s) => s.id === serviceId) ?? null,
    [services, serviceId],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [bizRes, servicesRes] = await Promise.all([
          fetch(`/api/business/${businessId}`, { cache: 'no-store' }),
          fetch(`/api/business/${businessId}/services`, { cache: 'no-store' }),
        ]);
        const biz = await bizRes.json().catch(() => null);
        const list = await servicesRes.json().catch(() => null);
        if (!alive) return;
        setBusinessName(biz?.business?.name ?? '');
        setServices(Array.isArray(list?.services) ? list.services : []);
      } catch {
        if (alive) setError('No pudimos cargar el negocio.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [businessId]);

  const loadSlots = useCallback(
    async (service: string, day: string) => {
      if (!service || !day) return;
      setLoadingSlots(true);
      setSlots([]);
      setSlot('');
      try {
        const res = await fetch(
          `/api/business/${businessId}/availability?serviceId=${encodeURIComponent(service)}&date=${day}`,
          { cache: 'no-store' },
        );
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          setError(data?.error || 'No pudimos ver los horarios.');
          return;
        }
        setSlots(Array.isArray(data.slots) ? data.slots : []);
      } catch {
        setError('Sin conexión. Intenta de nuevo.');
      } finally {
        setLoadingSlots(false);
      }
    },
    [businessId],
  );

  useEffect(() => {
    if (serviceId) void loadSlots(serviceId, date);
  }, [serviceId, date, loadSlots]);

  const reserve = async () => {
    if (saving || !serviceId || !slot) return;
    setError('');
    setSaving(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch(`/api/business/${businessId}/appointments`, {
        method: 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId, startsAt: slot, idempotencyKey: `${serviceId}-${slot}` }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudo reservar.');
        return;
      }
      setDone({ startsAt: data.startsAt });
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07070F] px-6 pb-16 pt-6 text-white">
      <div className="mx-auto w-full max-w-md">
        <Link href={`/affiliate/${businessId}`} className="inline-flex items-center gap-1 text-xs font-bold text-white/50">
          <ChevronLeft className="h-4 w-4" />
          Volver
        </Link>

        <h1 className="mt-4 text-2xl font-black tracking-tight">Reservar cita</h1>
        <p className="mt-1 text-sm text-white/50">{businessName || 'Cargando negocio…'}</p>

        {error && (
          <p className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-bold text-red-300">
            {error}
          </p>
        )}

        {done && (
          <div className="mt-6 rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
            <CalendarCheck className="mx-auto h-10 w-10 text-emerald-400" />
            <p className="mt-3 text-lg font-black">Cita reservada</p>
            <p className="mt-1 text-sm text-white/60">
              {new Date(done.startsAt).toLocaleString('es-MX', {
                weekday: 'long',
                day: '2-digit',
                month: 'long',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
            <Link
              href={`/affiliate/${businessId}`}
              className="mt-5 inline-flex rounded-2xl bg-white px-5 py-3 text-xs font-black text-black"
            >
              Volver al negocio
            </Link>
          </div>
        )}

        {!done && !loading && services.length === 0 && (
          <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-6 text-center">
            <p className="text-sm font-black">Este negocio aún no abre citas</p>
            <p className="mt-1 text-xs text-white/50">Puedes visitarlo o pedirle por la app.</p>
          </div>
        )}

        {!done && services.length > 0 && (
          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-white/40">Servicio</p>
              {services.map((service) => {
                const active = service.id === serviceId;
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => setServiceId(service.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                      active
                        ? 'border-pink-500 bg-pink-500/10'
                        : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-black">{service.name}</p>
                        <p className="mt-0.5 text-[11px] text-white/50">
                          {service.durationMinutes} min
                          {service.description ? ` · ${service.description}` : ''}
                        </p>
                      </div>
                      <span className="text-sm font-black text-emerald-400">
                        ${Number(service.price).toFixed(2)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selected && (
              <div className="space-y-3">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-wider text-white/40">Fecha</span>
                  <input
                    type="date"
                    value={date}
                    min={todayKey()}
                    onChange={(e) => setDate(e.target.value || todayKey())}
                    className="mt-1 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </label>

                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-white/40">Horarios</p>
                  {loadingSlots ? (
                    <p className="mt-2 flex items-center gap-2 text-xs text-white/50">
                      <Loader2 className="h-4 w-4 animate-spin" /> Buscando…
                    </p>
                  ) : slots.length === 0 ? (
                    <p className="mt-2 text-xs text-white/50">Sin horarios ese día. Prueba otra fecha.</p>
                  ) : (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {slots.map((s) => {
                        const active = s.startsAt === slot;
                        return (
                          <button
                            key={s.startsAt}
                            type="button"
                            onClick={() => setSlot(s.startsAt)}
                            className={`rounded-xl border px-2 py-2 text-xs font-black transition-colors ${
                              active
                                ? 'border-pink-500 bg-pink-500/15 text-white'
                                : 'border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.06]'
                            }`}
                          >
                            {new Date(s.startsAt).toLocaleTimeString('es-MX', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void reserve()}
                  disabled={saving || !slot}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF2E93] to-[#E91E63] px-4 py-3.5 text-sm font-black text-white disabled:opacity-40"
                >
                  <CalendarCheck className="h-4 w-4" />
                  {saving ? 'Reservando…' : 'Confirmar cita'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

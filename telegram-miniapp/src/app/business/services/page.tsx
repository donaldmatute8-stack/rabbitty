'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

/**
 * Catálogo de servicios (citas). Reutilizable por nicho.
 * Crear, editar y activar/desactivar.
 */

type Service = {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  bufferMinutes: number;
  price: number;
  depositCents: number;
  isActive: boolean;
};

const emptyForm = {
  id: '',
  name: '',
  durationMinutes: '30',
  bufferMinutes: '0',
  price: '0',
  depositCents: '0',
  isActive: true,
};

export default function BusinessServicesPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/services', { headers: headers || undefined, cache: 'no-store' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudieron cargar los servicios.');
        return;
      }
      setServices(Array.isArray(data.services) ? data.services : []);
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const edit = (service: Service) => {
    setForm({
      id: service.id,
      name: service.name,
      durationMinutes: String(service.durationMinutes),
      bufferMinutes: String(service.bufferMinutes),
      price: String(service.price),
      depositCents: String(service.depositCents),
      isActive: service.isActive,
    });
  };

  const save = async () => {
    if (saving) return;
    setError('');
    if (form.name.trim().length < 2) {
      setError('El nombre del servicio es obligatorio.');
      return;
    }
    setSaving(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const url = form.id ? `/api/business/services/${form.id}` : '/api/business/services';
      const res = await fetch(url, {
        method: form.id ? 'PATCH' : 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          durationMinutes: Number(form.durationMinutes),
          bufferMinutes: Number(form.bufferMinutes),
          price: Number(form.price),
          depositCents: Number(form.depositCents),
          isActive: form.isActive,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudo guardar.');
        return;
      }
      setForm(emptyForm);
      await load();
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (service: Service) => {
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      await fetch(`/api/business/services/${service.id}`, {
        method: 'PATCH',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: service.name,
          durationMinutes: service.durationMinutes,
          bufferMinutes: service.bufferMinutes,
          price: service.price,
          depositCents: service.depositCents,
          isActive: !service.isActive,
        }),
      });
      await load();
    } catch {
      setError('No se pudo cambiar el estado.');
    }
  };

  return (
    <div
      className="px-6 pb-6 max-w-2xl mx-auto w-full"
      style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 16px) + 24px)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Servicios</h1>
          <p className="mt-1 text-sm text-gray-500">Lo que agendas y cobras por cita.</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
          {error}
        </p>
      )}

      <div className="mt-4 space-y-3 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
        <p className="text-[11px] font-black uppercase tracking-wider text-gray-500">
          {form.id ? 'Editar servicio' : 'Nuevo servicio'}
        </p>
        <input
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value.slice(0, 80) })}
          placeholder="Ej. Corte de cabello"
          className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm outline-none"
        />
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] font-bold text-gray-500">
            Duración (min)
            <input
              value={form.durationMinutes}
              onChange={(e) => setForm({ ...form, durationMinutes: e.target.value.replace(/\D/g, '').slice(0, 3) })}
              inputMode="numeric"
              className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-black text-gray-900 outline-none"
            />
          </label>
          <label className="text-[11px] font-bold text-gray-500">
            Precio (MXN)
            <input
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value.replace(/[^0-9.]/g, '').slice(0, 8) })}
              inputMode="decimal"
              className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-black text-gray-900 outline-none"
            />
          </label>
          <label className="text-[11px] font-bold text-gray-500">
            Buffer (min)
            <input
              value={form.bufferMinutes}
              onChange={(e) => setForm({ ...form, bufferMinutes: e.target.value.replace(/\D/g, '').slice(0, 3) })}
              inputMode="numeric"
              className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-black text-gray-900 outline-none"
            />
          </label>
          <label className="text-[11px] font-bold text-gray-500">
            Seña (centavos)
            <input
              value={form.depositCents}
              onChange={(e) => setForm({ ...form, depositCents: e.target.value.replace(/\D/g, '').slice(0, 6) })}
              inputMode="numeric"
              className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-black text-gray-900 outline-none"
            />
          </label>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-black px-4 py-3 text-xs font-black text-white disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Agregar servicio'}
          </button>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(emptyForm)}
              className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-xs font-black text-gray-700"
            >
              Cancelar
            </button>
          )}
        </div>
      </div>

      {loading && services.length === 0 && <p className="mt-5 text-sm text-gray-500">Cargando…</p>}

      <ul className="mt-5 space-y-2">
        {services.map((service) => (
          <li key={service.id} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-black text-gray-900">{service.name}</p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  {service.durationMinutes} min · ${Number(service.price).toFixed(2)}
                  {service.depositCents > 0 ? ` · seña $${(service.depositCents / 100).toFixed(2)}` : ''}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${
                  service.isActive ? 'bg-emerald-500/10 text-emerald-700' : 'bg-gray-200 text-gray-600'
                }`}
              >
                {service.isActive ? 'Activo' : 'Pausado'}
              </span>
            </div>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => edit(service)}
                className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-[10px] font-black text-gray-700"
              >
                Editar
              </button>
              <button
                type="button"
                onClick={() => void toggle(service)}
                className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-[10px] font-black text-gray-700"
              >
                {service.isActive ? 'Pausar' : 'Activar'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

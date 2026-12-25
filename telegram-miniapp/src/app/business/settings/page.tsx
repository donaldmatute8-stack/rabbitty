'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Clock, CreditCard, KeyRound, Save, ShieldCheck, Store } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

const DAYS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'Lun' },
  { value: 2, label: 'Mar' },
  { value: 3, label: 'Mié' },
  { value: 4, label: 'Jue' },
  { value: 5, label: 'Vie' },
  { value: 6, label: 'Sáb' },
  { value: 7, label: 'Dom' },
];

interface BusinessSettings {
  id: string;
  name?: string | null;
  description?: string | null;
  address?: string | null;
  category?: string | null;
  activeDays?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  timezone?: string | null;
}

function parseDayList(raw: string | null | undefined): number[] {
  try {
    const parsed = JSON.parse(raw || '[1,2,3,4,5,6,7]');
    if (!Array.isArray(parsed)) return [1, 2, 3, 4, 5, 6, 7];
    const days = Array.from(
      new Set(parsed.map((d) => Number(d)).map((d) => (d === 0 ? 7 : d)).filter((d) => d >= 1 && d <= 7)),
    ).sort((a, b) => a - b);
    return days.length ? days : [1, 2, 3, 4, 5, 6, 7];
  } catch {
    return [1, 2, 3, 4, 5, 6, 7];
  }
}

export default function SettingsPage() {
  const [business, setBusiness] = useState<BusinessSettings | null>(null);
  const [loadingBiz, setLoadingBiz] = useState(true);
  const [pinEnabled, setPinEnabled] = useState<boolean | null>(null);
  const [pin, setPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [pinMessage, setPinMessage] = useState('');
  const [pinError, setPinError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoMessage, setInfoMessage] = useState('');
  const [infoError, setInfoError] = useState('');

  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('20:00');
  const [savingHours, setSavingHours] = useState(false);
  const [hoursMessage, setHoursMessage] = useState('');
  const [hoursError, setHoursError] = useState('');

  const [cardAvailable, setCardAvailable] = useState<boolean | null>(null);
  const [cardReason, setCardReason] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
        const [pinRes, bizRes] = await Promise.all([
          fetch('/api/business/pin', { headers: headers || undefined, cache: 'no-store' }),
          fetch('/api/business', { headers: headers || undefined, cache: 'no-store' }),
        ]);
        const pinData = await pinRes.json().catch(() => null);
        const bizData = await bizRes.json().catch(() => null);
        if (!alive) return;
        setPinEnabled(Boolean(pinData?.enabled));
        const biz: BusinessSettings | null = bizData?.success ? bizData.business : null;
        setBusiness(biz);
        if (biz) {
          setName(biz.name || '');
          setDescription(biz.description || '');
          setAddress(biz.address || '');
          setCategory(biz.category || '');
          setDays(parseDayList(biz.activeDays));
          setStartTime(biz.startTime || '09:00');
          setEndTime(biz.endTime || '20:00');
          try {
            const capsRes = await fetch(`/api/pay/capabilities?businessId=${encodeURIComponent(biz.id)}`, { cache: 'no-store' });
            const caps = await capsRes.json().catch(() => null);
            if (alive && caps?.success) {
              setCardAvailable(Boolean(caps?.methods?.card?.available));
              setCardReason(caps?.methods?.card?.reason || null);
            }
          } catch {
            if (alive) setCardAvailable(false);
          }
        }
      } catch {
        if (alive) {
          setPinEnabled(false);
          setCardAvailable(false);
        }
      } finally {
        if (alive) setLoadingBiz(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const savePin = async () => {
    if (savingPin) return;
    setPinError('');
    setPinMessage('');
    if (!/^\d{4,6}$/.test(pin)) {
      setPinError('El PIN debe tener entre 4 y 6 dígitos.');
      return;
    }
    setSavingPin(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/pin', {
        method: 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setPinError(data?.error || 'No se pudo guardar el PIN.');
        return;
      }
      setPinEnabled(true);
      setPin('');
      setPinMessage('PIN guardado. Se pedirá al validar un canje.');
    } catch {
      setPinError('Sin conexión. Intenta de nuevo.');
    } finally {
      setSavingPin(false);
    }
  };

  const patchBusiness = async (payload: Record<string, unknown>) => {
    const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
    const res = await fetch('/api/business', {
      method: 'PATCH',
      headers: { ...(headers || {}), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || 'No se pudo guardar.');
    }
    return data.business as BusinessSettings;
  };

  const saveInfo = async () => {
    if (savingInfo) return;
    setInfoError('');
    setInfoMessage('');
    if (name.trim().length < 2) {
      setInfoError('El nombre debe tener al menos 2 caracteres.');
      return;
    }
    setSavingInfo(true);
    try {
      const updated = await patchBusiness({ name, description, address, category });
      setBusiness((prev) => ({ ...(prev || { id: updated.id }), ...updated }));
      setInfoMessage('Datos del negocio guardados.');
    } catch (e) {
      setInfoError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setSavingInfo(false);
    }
  };

  const toggleDay = (value: number) => {
    setDays((prev) => (prev.includes(value) ? prev.filter((d) => d !== value) : [...prev, value].sort((a, b) => a - b)));
    setHoursMessage('');
    setHoursError('');
  };

  const saveHours = async () => {
    if (savingHours) return;
    setHoursError('');
    setHoursMessage('');
    if (days.length === 0) {
      setHoursError('Elige al menos un día de atención.');
      return;
    }
    setSavingHours(true);
    try {
      const updated = await patchBusiness({ activeDays: days, startTime, endTime });
      setBusiness((prev) => ({ ...(prev || { id: updated.id }), ...updated }));
      setHoursMessage('Horario actualizado.');
    } catch (e) {
      setHoursError(e instanceof Error ? e.message : 'No se pudo guardar el horario.');
    } finally {
      setSavingHours(false);
    }
  };

  const cardStyle = { background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' };

  return (
    <div className="min-h-full px-4 pb-8 pt-5 md:px-8" style={{ color: 'var(--text-primary)' }}>
      <div className="mx-auto max-w-3xl">
        <div className="mb-5">
          <p className="text-[12px] font-black uppercase tracking-[0.18em]" style={{ color: '#E91E63' }}>
            Negocio
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Configuración</h1>
          <p className="mt-1 text-base" style={{ color: 'var(--text-secondary)' }}>
            Datos, horario, Cobro con tarjeta y seguridad de tu negocio.
          </p>
        </div>

        <div className="space-y-4">
          {/* Datos del negocio */}
          <section className="rounded-3xl p-4 md:p-5" style={cardStyle}>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: 'rgba(233,30,99,0.14)', color: '#E91E63' }}>
                <Store size={20} />
              </div>
              <div>
                <h2 className="text-lg font-black">Datos del negocio</h2>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Así te ven los Rabbititers.</p>
              </div>
            </div>
            {loadingBiz ? (
              <div className="h-40 animate-pulse rounded-2xl" style={{ background: 'var(--bg-subtle)' }} />
            ) : (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-bold">Nombre</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="min-h-12 w-full rounded-2xl px-4 text-base font-semibold outline-none"
                    style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-bold">Descripción</span>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    className="w-full rounded-2xl px-4 py-3 text-base outline-none"
                    style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </label>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-bold">Dirección</span>
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="min-h-12 w-full rounded-2xl px-4 text-base outline-none"
                      style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-bold">Giro / categoría</span>
                    <input
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="min-h-12 w-full rounded-2xl px-4 text-base outline-none"
                      style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                  </label>
                </div>
                {infoError && <p className="text-sm font-bold" style={{ color: 'var(--error)' }}>{infoError}</p>}
                {infoMessage && <p className="text-sm font-bold" style={{ color: 'var(--success)' }}>{infoMessage}</p>}
                <button
                  type="button"
                  onClick={() => void saveInfo()}
                  disabled={savingInfo || loadingBiz}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-black text-white disabled:opacity-50"
                  style={{ background: 'var(--rabbitty-pink)' }}
                >
                  <Save size={16} /> {savingInfo ? 'Guardando…' : 'Guardar datos'}
                </button>
              </div>
            )}
          </section>

          {/* Horario */}
          <section className="rounded-3xl p-4 md:p-5" style={cardStyle}>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: 'rgba(233,30,99,0.14)', color: '#E91E63' }}>
                <Clock size={20} />
              </div>
              <div>
                <h2 className="text-lg font-black">Horario de atención</h2>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Zona horaria: {business?.timezone || 'America/Mexico_City'}
                </p>
              </div>
            </div>
            <div className="mb-4 flex flex-wrap gap-2">
              {DAYS.map((d) => {
                const active = days.includes(d.value);
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => toggleDay(d.value)}
                    aria-pressed={active}
                    className="min-h-11 min-w-14 rounded-2xl px-3 text-sm font-black"
                    style={{
                      background: active ? '#E91E63' : 'var(--bg-subtle)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Abre</span>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="min-h-12 w-full rounded-2xl px-4 text-base font-semibold outline-none"
                  style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-bold">Cierra</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="min-h-12 w-full rounded-2xl px-4 text-base font-semibold outline-none"
                  style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </label>
            </div>
            {hoursError && <p className="mt-3 text-sm font-bold" style={{ color: 'var(--error)' }}>{hoursError}</p>}
            {hoursMessage && <p className="mt-3 text-sm font-bold" style={{ color: 'var(--success)' }}>{hoursMessage}</p>}
            <button
              type="button"
              onClick={() => void saveHours()}
              disabled={savingHours}
              className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-black text-white disabled:opacity-50"
              style={{ background: 'var(--rabbitty-pink)' }}
            >
              <Save size={16} /> {savingHours ? 'Guardando…' : 'Guardar horario'}
            </button>
          </section>

          {/* Rabbitty Pay */}
          <section className="rounded-3xl p-4 md:p-5" style={cardStyle}>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'rgba(139,92,246,0.16)', color: '#A78BFA' }}>
                <CreditCard size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-black">Rabbitty Pay · tarjeta</h2>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {cardAvailable === null
                    ? 'Comprobando estado…'
                    : cardAvailable
                      ? 'Activo: tus clientes pueden pagar con tarjeta desde la app.'
                      : cardReason || 'Pendiente de conectar tu cuenta de cobros.'}
                </p>
              </div>
              <span
                className="rounded-full px-3 py-1 text-[12px] font-black"
                style={{
                  background: cardAvailable ? 'rgba(76,175,80,0.16)' : 'rgba(245,158,11,0.14)',
                  color: cardAvailable ? 'var(--success)' : 'var(--warning)',
                }}
              >
                {cardAvailable === null ? '…' : cardAvailable ? 'Activo' : 'Pendiente'}
              </span>
            </div>
          </section>

          {/* PIN */}
          <section className="rounded-3xl p-4 md:p-5" style={cardStyle}>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'rgba(233,30,99,0.14)', color: '#E91E63' }}>
                <KeyRound size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-black">PIN de canjes</h2>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {pinEnabled === null
                    ? 'Comprobando…'
                    : pinEnabled
                      ? 'Activo: se pide al validar un canje.'
                      : 'Sin PIN: cualquier sesión de tu negocio puede validar.'}
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                placeholder={pinEnabled ? 'Nuevo PIN (4–6)' : 'PIN (4–6)'}
                className="min-h-12 w-full rounded-2xl px-4 text-center text-lg font-black tracking-[0.3em] outline-none"
                style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
              />
              <button
                type="button"
                onClick={() => void savePin()}
                disabled={savingPin || pin.length < 4}
                className="min-h-12 shrink-0 rounded-2xl px-5 text-sm font-black text-white disabled:opacity-40"
                style={{ background: 'var(--rabbitty-pink)' }}
              >
                {savingPin ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
            {pinMessage && <p className="mt-2 text-sm font-bold" style={{ color: 'var(--success)' }}>{pinMessage}</p>}
            {pinError && <p className="mt-2 text-sm font-bold" style={{ color: 'var(--error)' }}>{pinError}</p>}
          </section>

          <Link
            href="/business/pos-shifts"
            className="flex min-h-16 items-center gap-3 rounded-3xl p-4"
            style={cardStyle}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: 'rgba(233,30,99,0.14)', color: '#E91E63' }}>
              <ShieldCheck size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-black">Turnos POS</p>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                Recibe avisos antes del vencimiento y autoriza renovaciones con términos.
              </p>
            </div>
            <ChevronRight size={18} style={{ color: 'var(--text-muted)' }} />
          </Link>
        </div>
      </div>
    </div>
  );
}

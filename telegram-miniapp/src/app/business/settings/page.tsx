'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, ChevronRight, Settings, KeyRound } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

export default function SettingsPage() {
  const [pinEnabled, setPinEnabled] = useState<boolean | null>(null);
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
        const res = await fetch('/api/business/pin', {
          headers: headers || undefined,
          cache: 'no-store',
        });
        const data = await res.json().catch(() => null);
        if (alive) setPinEnabled(Boolean(data?.enabled));
      } catch {
        if (alive) setPinEnabled(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const savePin = async () => {
    if (saving) return;
    setError('');
    setMessage('');
    if (!/^\d{4,6}$/.test(pin)) {
      setError('El PIN debe tener entre 4 y 6 dígitos.');
      return;
    }
    setSaving(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/pin', {
        method: 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudo guardar el PIN.');
        return;
      }
      setPinEnabled(true);
      setPin('');
      setMessage('PIN guardado. Se pedirá al validar un canje.');
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-full px-4 pb-24 pt-4" style={{ color: 'var(--text-primary)' }}>
      <div className="mb-4">
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-pink-500">Negocio</p>
        <h1 className="mt-1 text-2xl font-black">Configuración</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">Seguridad y operación de tu negocio.</p>
      </div>

      <div className="space-y-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-500/15 text-pink-400">
              <KeyRound size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black">PIN de canjes</p>
              <p className="text-xs text-[var(--text-muted)]">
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
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-black/20 px-3 py-2.5 text-center text-lg font-black tracking-[0.3em] outline-none"
            />
            <button
              type="button"
              onClick={() => void savePin()}
              disabled={saving || pin.length < 4}
              className="shrink-0 rounded-xl bg-black px-4 py-2.5 text-xs font-black text-white disabled:opacity-40"
            >
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
          {message && <p className="mt-2 text-[11px] font-bold text-emerald-500">{message}</p>}
          {error && <p className="mt-2 text-[11px] font-bold text-red-500">{error}</p>}
        </div>

        <Link
          href="/business/pos-shifts"
          className="flex items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-500/15 text-pink-400">
            <ShieldCheck size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black">Turnos POS</p>
            <p className="text-xs text-[var(--text-muted)]">
              Recibe avisos antes del vencimiento y autoriza renovaciones con términos.
            </p>
          </div>
          <ChevronRight size={16} className="text-[var(--text-muted)]" />
        </Link>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 opacity-70">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 text-[var(--text-muted)]">
              <Settings size={18} />
            </div>
            <div>
              <p className="text-sm font-black">Más ajustes</p>
              <p className="text-xs text-[var(--text-muted)]">Próximamente.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

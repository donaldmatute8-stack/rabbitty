'use client';

import { useEffect, useState } from 'react';
import { Mail, X } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthProvider';
import { PlatformBridge } from '@/lib/platform';
import { useToast } from '@/contexts/ToastContext';

const DISMISS_KEY = 'rabbitty_email_optin_dismissed_v1';

/**
 * Opt-in de email para usuarios existentes. No bloquea: una tarjeta una vez.
 * El alta ya captura el consentimiento; esto cubre a quienes ya tenían cuenta.
 */
export function EmailOptInBanner() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    try {
      const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissed && Date.now() - dismissed < 30 * 24 * 3600_000) return;
    } catch {
      /* sin localStorage */
    }
    let alive = true;
    (async () => {
      try {
        const headers = await PlatformBridge.getAuthHeaders();
        const res = await fetch('/api/notifications/preferences', { headers: headers || {}, cache: 'no-store' });
        const data = await res.json();
        if (alive && res.ok && data?.emailEnabled === false) setVisible(true);
      } catch {
        /* best-effort */
      }
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* noop */
    }
  };

  const enable = async () => {
    setBusy(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders();
      const res = await fetch('/api/notifications/preferences', {
        method: 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailEnabled: true }),
      });
      if (!res.ok) throw new Error('No se pudo activar');
      showToast('Email activado. Te avisaremos de novedades y funciones.', 'success');
      setVisible(false);
    } catch {
      showToast('No pudimos activar el email. Intenta desde Configuración.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!visible) return null;

  return (
    <div className="mx-1 mb-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
          <Mail size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-[12.5px] font-black text-white">Recibe las novedades por email</p>
          <p className="m-0 mt-1 text-[11px] leading-relaxed text-white/55">
            Nuevas funciones, cómo ganar y canjear Bunz, y promociones. Sin spam.
          </p>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void enable()}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-emerald-950 disabled:opacity-50"
            >
              {busy ? 'Activando…' : 'Activar email'}
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-white/60"
            >
              Ahora no
            </button>
          </div>
        </div>
        <button type="button" onClick={dismiss} className="rounded-full p-1 text-white/30 hover:text-white" aria-label="Cerrar">
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

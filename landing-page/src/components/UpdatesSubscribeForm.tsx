'use client';

import { useState } from 'react';
import { Mail, CheckCircle2 } from 'lucide-react';

/** Alta pública desde rabbitty.me/updates. Doble opt-in. */
export function UpdatesSubscribeForm() {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!consent) {
      setMessage({ ok: false, text: 'Marca la casilla para recibir los avisos.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/updates/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, locale: 'es', source: 'landing-updates' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setMessage({ ok: false, text: data?.error || 'No pudimos registrar tu correo.' });
        return;
      }
      setMessage({
        ok: true,
        text: data.already
          ? 'Ese correo ya está suscrito. Te avisaremos en la próxima versión.'
          : 'Revisa tu correo y confirma la suscripción.',
      });
      setEmail('');
      setConsent(false);
    } catch {
      setMessage({ ok: false, text: 'Error de conexión. Intenta de nuevo.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center gap-2">
        <Mail className="h-4 w-4 text-pink-300" />
        <p className="m-0 text-sm font-black">Recibe las novedades por correo</p>
      </div>
      <p className="m-0 mt-1.5 text-[12px] leading-relaxed text-white/50">
        Un aviso cuando salga una versión nueva (APK o App Store) o una novedad importante.
        Te pediremos confirmar tu correo.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="tu@correo.com"
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-[13px] text-white outline-none placeholder:text-white/25 focus:border-pink-500/50"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-gradient-to-r from-pink-600 to-rose-600 px-4 py-2.5 text-[12px] font-black text-white transition hover:brightness-110 disabled:opacity-50"
        >
          {busy ? 'Enviando…' : 'Suscribirme'}
        </button>
      </div>
      <label className="mt-3 flex cursor-pointer items-start gap-2">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 accent-pink-500"
        />
        <span className="text-[10.5px] leading-relaxed text-white/40">
          Acepto recibir avisos por correo de Rabbitty. Puedo darme de baja desde cualquier correo.
        </span>
      </label>
      {message && (
        <p className={`m-0 mt-3 flex items-start gap-1.5 text-[11.5px] ${message.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
          {message.ok && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          {message.text}
        </p>
      )}
    </form>
  );
}

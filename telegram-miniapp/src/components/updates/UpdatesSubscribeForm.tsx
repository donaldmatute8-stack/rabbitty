'use client';

import { useState } from 'react';
import { Mail } from 'lucide-react';

/**
 * Alta pública a la lista de novedades/releases.
 * Doble opt-in: el aviso real solo empieza cuando el usuario confirma el correo.
 */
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
        body: JSON.stringify({ email, locale: 'es', source: 'updates' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setMessage({ ok: false, text: data?.error || 'No pudimos registrar tu correo.' });
        return;
      }
      if (data.already) {
        setMessage({ ok: true, text: 'Ese correo ya está suscrito. Te avisaremos en la próxima versión.' });
      } else {
        setMessage({ ok: true, text: 'Revisa tu correo y confirma la suscripción.' });
      }
      setEmail('');
      setConsent(false);
    } catch {
      setMessage({ ok: false, text: 'Error de conexión. Intenta de nuevo.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      style={{
        border: '1px solid rgba(255,255,255,0.10)',
        background: 'rgba(255,255,255,0.03)',
        borderRadius: 20,
        padding: 16,
        marginBottom: 22,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Mail size={15} style={{ color: '#FF8FB8' }} />
        <p style={{ margin: 0, fontSize: 13, fontWeight: 900 }}>Recibe las novedades</p>
      </div>
      <p style={{ margin: '4px 0 12px', fontSize: 11.5, lineHeight: 1.5, color: 'rgba(255,255,255,0.5)' }}>
        Un correo cuando salga una versión nueva (APK o App Store) o una novedad importante. Te pediremos confirmar tu correo.
      </p>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="tu@correo.com"
          style={{
            flex: 1,
            minWidth: 0,
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(0,0,0,0.35)',
            color: '#fff',
            fontSize: 13,
            padding: '10px 12px',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={busy}
          style={{
            border: 'none',
            borderRadius: 12,
            background: 'linear-gradient(90deg,#E91E63,#8B5CF6)',
            color: '#fff',
            fontSize: 12,
            fontWeight: 900,
            padding: '10px 14px',
            cursor: busy ? 'wait' : 'pointer',
            opacity: busy ? 0.6 : 1,
          }}
        >
          {busy ? 'Enviando…' : 'Suscribirme'}
        </button>
      </div>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 10, cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          style={{ marginTop: 2 }}
        />
        <span style={{ fontSize: 10.5, lineHeight: 1.5, color: 'rgba(255,255,255,0.45)' }}>
          Acepto recibir avisos por correo de Rabbitty. Puedo darme de baja desde cualquier correo.
        </span>
      </label>
      {message && (
        <p style={{ margin: '10px 0 0', fontSize: 11.5, color: message.ok ? '#34D399' : '#FB7185' }}>
          {message.text}
        </p>
      )}
    </form>
  );
}

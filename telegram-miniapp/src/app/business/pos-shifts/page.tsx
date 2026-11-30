'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ShieldCheck, Clock, RefreshCw, AlertTriangle, Loader2 } from 'lucide-react';
import { PlatformBridge } from '@/lib/platform';

type TermsSection = { title: string; paragraphs: string[]; bullets?: string[] };
type Shift = {
  sessionId: string;
  terminalId: string;
  terminalName: string;
  businessName: string | null;
  staffName: string;
  staffRole: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  remainingMs: number | null;
  expired: boolean;
  canRenew: boolean;
  reason: string | null;
};

type ApiResponse = {
  shifts: Shift[];
  terms: { version: string; title: string; sections: TermsSection[] };
  defaultExtensionHours: number;
  error?: string;
};

function fmt(value?: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' });
}

function remainingLabel(shift: Shift) {
  if (shift.expired) return 'Vencido';
  const ms = shift.remainingMs ?? 0;
  const totalMin = Math.max(1, Math.round(ms / 60_000));
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export default function BusinessPosShiftsPage() {
  const searchParams = useSearchParams();
  const focusSession = searchParams.get('session');
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<Shift | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await PlatformBridge.getAuthHeaders();
      const res = await fetch('/api/business/pos-shifts', { headers, cache: 'no-store' });
      const json = (await res.json()) as ApiResponse;
      if (!res.ok) throw new Error(json.error || 'No se pudieron cargar los turnos');
      setData(json);
      if (focusSession) {
        const found = json.shifts.find((s) => s.sessionId === focusSession);
        if (found) setTarget(found);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar');
    } finally {
      setLoading(false);
    }
  }, [focusSession]);

  useEffect(() => {
    void load();
  }, [load]);

  const shifts = useMemo(() => data?.shifts ?? [], [data]);

  const renew = async () => {
    if (!target || !data || !accepted) return;
    setSubmitting(true);
    setNotice(null);
    try {
      const headers = await PlatformBridge.getAuthHeaders();
      const res = await fetch('/api/business/pos-shifts', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: target.sessionId,
          termsVersion: data.terms.version,
          acceptTerms: true,
          expectedExpiresAt: target.expiresAt,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No se pudo renovar el turno');
      setNotice(`Turno renovado hasta ${fmt(json.newExpiresAt)}.`);
      setTarget(null);
      setAccepted(false);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'No se pudo renovar');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-full px-4 pb-24 pt-4" style={{ color: 'var(--text-primary)' }}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-pink-500">Seguridad POS</p>
          <h1 className="mt-1 text-2xl font-black">Turnos de empleados</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Recibe avisos antes del vencimiento y renueva con autorización explícita.
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2"
          aria-label="Actualizar"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {notice && (
        <div className="mb-4 rounded-2xl border border-pink-500/20 bg-pink-500/10 px-4 py-3 text-sm">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
          <Loader2 size={16} className="animate-spin" /> Cargando turnos…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          <div className="flex items-center gap-2 font-bold"><AlertTriangle size={16} /> {error}</div>
        </div>
      ) : shifts.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-sm text-[var(--text-muted)]">
          No hay turnos activos próximos a vencer. Cuando falten 8 h, 2 h o 30 min recibirás una notificación.
        </div>
      ) : (
        <div className="space-y-3">
          {shifts.map((shift) => {
            const urgent = (shift.remainingMs ?? 0) <= 30 * 60_000;
            return (
              <div
                key={shift.sessionId}
                className={`rounded-2xl border p-4 ${focusSession === shift.sessionId ? 'border-pink-500/40 bg-pink-500/5' : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black">{shift.staffName} · {shift.terminalName}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {shift.businessName ? `${shift.businessName} · ` : ''}vence {fmt(shift.expiresAt)}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-bold ${shift.expired ? 'bg-red-500/15 text-red-400' : urgent ? 'bg-amber-500/15 text-amber-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                    {remainingLabel(shift)}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="text-[11px] text-[var(--text-muted)]">
                    <Clock size={12} className="mr-1 inline" />
                    Inicio: {fmt(shift.startedAt)}
                  </div>
                  {shift.canRenew ? (
                    <button
                      onClick={() => { setTarget(shift); setAccepted(false); setNotice(null); }}
                      className="inline-flex items-center gap-1 rounded-xl bg-pink-500 px-3 py-2 text-xs font-bold text-white"
                    >
                      <ShieldCheck size={14} /> Renovar
                    </button>
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">{shift.reason || 'No renovable'}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {target && data && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-4 sm:items-center">
          <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-amber-400">Autorización requerida</p>
                <h2 className="mt-1 text-lg font-black">{data.terms.title}</h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {target.staffName} · {target.terminalName} · vence {fmt(target.expiresAt)}
                </p>
              </div>
              <button onClick={() => { setTarget(null); setAccepted(false); }} className="text-sm text-[var(--text-muted)]">Cerrar</button>
            </div>

            <div className="mb-4 rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-100">
              Al autorizar, el turno se extiende {data.defaultExtensionHours} horas. La autorización queda registrada con fecha, usuario, turno, terminal, IP y agente de usuario.
            </div>

            <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Versión {data.terms.version}</p>
              {data.terms.sections.map((section) => (
                <section key={section.title}>
                  <h3 className="text-sm font-black">{section.title}</h3>
                  <div className="mt-1 space-y-2 text-xs leading-relaxed text-[var(--text-muted)]">
                    {section.paragraphs.map((p) => <p key={p}>{p}</p>)}
                  </div>
                </section>
              ))}
            </div>

            <label className="mt-4 flex items-start gap-3 rounded-2xl border border-[var(--border-subtle)] p-3 text-xs">
              <input type="checkbox" className="mt-0.5 h-4 w-4" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
              <span>
                Soy el propietario o tengo facultades para autorizar esta renovación. He leído y acepto {data.terms.title} versión {data.terms.version}.
              </span>
            </label>

            <div className="mt-4 flex gap-2">
              <button
                onClick={() => { setTarget(null); setAccepted(false); }}
                className="flex-1 rounded-xl border border-[var(--border-subtle)] px-4 py-3 text-sm font-bold"
              >
                Cancelar
              </button>
              <button
                disabled={!accepted || submitting}
                onClick={() => void renew()}
                className="flex-1 rounded-xl bg-pink-500 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                {submitting ? 'Autorizando…' : 'Autorizar y renovar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

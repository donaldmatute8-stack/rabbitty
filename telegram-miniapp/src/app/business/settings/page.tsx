'use client';

import Link from 'next/link';
import { ShieldCheck, ChevronRight, Settings } from 'lucide-react';

export default function SettingsPage() {
  return (
    <div className="min-h-full px-4 pb-24 pt-4" style={{ color: 'var(--text-primary)' }}>
      <div className="mb-4">
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-pink-500">Negocio</p>
        <h1 className="mt-1 text-2xl font-black">Configuración</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">Seguridad y operación de tu negocio.</p>
      </div>

      <div className="space-y-3">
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

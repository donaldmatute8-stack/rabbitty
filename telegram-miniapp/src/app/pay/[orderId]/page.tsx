'use client';

/**
 * Página de pago in-app para el enlace /pay/[orderId] (Rabbitty Pay).
 * Destino al tocar el enlace "Tu cuenta" o al escanear el QR del POS.
 *
 * Reglas de entrada:
 *  - Sin sesión: no se paga a ciegas; se ofrece el pago en el navegador.
 *  - Con sesión: se consulta el contexto de la orden. Si la cuenta es de OTRA
 *    persona, se pide una confirmación explícita (pago por terceros) antes de
 *    abrir el cobro. Si el contexto falla, se abre el pago normal para no
 *    bloquear al comensal.
 */

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { InAppPaySheet } from '@/components/affiliate/InAppPaySheet';
import { useAuth } from '@/features/auth/AuthProvider';
import { PlatformBridge } from '@/lib/platform';

type PayContext = {
  ok: true;
  isOwner: boolean;
  ownerName: string | null;
  businessName: string | null;
  total: number;
  settled: boolean;
};

const WEB_PAY_BASE = 'https://admin.rabbitty.me';

export default function PayBillPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const orderId = params?.orderId;

  const [context, setContext] = useState<PayContext | null>(null);
  const [contextState, setContextState] = useState<'loading' | 'ready' | 'failed'>('loading');
  // Reintento de verificación: NUNCA se abre el cobro sin contexto. Si el
  // chequeo falla no se cae al pago "normal" (eso permitiría saltarse la
  // confirmación de pago por terceros).
  const [contextAttempt, setContextAttempt] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId || !user) return;
    let alive = true;
    (async () => {
      try {
        const headers = await PlatformBridge.getAuthHeaders();
        const res = await fetch(`/api/pay/context?orderId=${encodeURIComponent(orderId)}`, {
          cache: 'no-store',
          headers: headers || {},
        });
        const data = await res.json().catch(() => null);
        if (!alive) return;
        if (res.ok && data?.ok) {
          setContext(data as PayContext);
          // Si la cuenta es del propio pagador, no hay nada que confirmar.
          if (data.isOwner) setConfirmed(true);
          setContextState('ready');
        } else {
          setContextState('failed');
        }
      } catch {
        if (alive) setContextState('failed');
      }
    })();
    return () => {
      alive = false;
    };
  }, [orderId, user, contextAttempt]);

  if (!orderId) {
    return (
      <div className="bg-[#0D0D15] min-h-screen flex flex-col items-center justify-center gap-3 text-white px-6 text-center">
        <p className="text-sm text-gray-400">Enlace de pago no válido.</p>
        <Link href="/" className="text-pink-400 font-bold text-sm">Volver al inicio</Link>
      </div>
    );
  }

  const webPayUrl = `${WEB_PAY_BASE}/pay/${encodeURIComponent(orderId)}`;

  if (authLoading) {
    return <FullScreenSpinner label="Abriendo tu cuenta…" />;
  }

  // Sin sesión en la app: el pago no puede identificarte. Se paga en el navegador.
  if (!user) {
    return (
      <div className="bg-[#0D0D15] min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center text-white">
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-white/40">Rabbitty Pay</p>
        <h1 className="text-xl font-black leading-tight">Inicia sesión para pagar desde la app</h1>
        <p className="max-w-xs text-xs leading-relaxed text-white/50">
          Si no tienes cuenta o prefieres no entrar ahora, puedes pagar esta cuenta en el navegador.
        </p>
        <a
          href={webPayUrl}
          className="mt-1 w-full max-w-xs rounded-2xl bg-[#E91E63] px-5 py-3.5 text-sm font-black text-white no-underline"
        >
          Pagar en el navegador
        </a>
        <Link href="/login" className="text-xs font-bold text-pink-400 no-underline">
          Iniciar sesión
        </Link>
      </div>
    );
  }

  if (contextState === 'loading') {
    return <FullScreenSpinner label="Revisando la cuenta…" />;
  }

  if (contextState === 'failed') {
    return (
      <div className="bg-[#0D0D15] min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center text-white">
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-white/40">Rabbitty Pay</p>
        <h1 className="text-xl font-black leading-tight">No pudimos verificar esta cuenta</h1>
        <p className="max-w-xs text-xs leading-relaxed text-white/50">
          Revisa tu conexión e inténtalo de nuevo. No abriremos el cobro hasta confirmar de quién es la cuenta.
        </p>
        <button
          type="button"
          onClick={() => {
            setContextState('loading');
            setContextAttempt((attempt) => attempt + 1);
          }}
          className="mt-1 w-full max-w-xs rounded-2xl bg-[#E91E63] px-5 py-3.5 text-sm font-black text-white"
        >
          Reintentar
        </button>
        <button
          type="button"
          onClick={() => router.replace('/')}
          className="w-full max-w-xs rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-3 text-xs font-bold text-white/60"
        >
          Cerrar
        </button>
      </div>
    );
  }

  // Pago de otra persona: confirmación explícita antes de abrir el cobro.
  if (contextState === 'ready' && context && !context.isOwner && !confirmed) {
    return (
      <div className="bg-[#0D0D15] min-h-screen flex flex-col justify-center gap-4 px-5 py-8 text-white">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-400/10">
          <ShieldCheck size={20} className="text-amber-300" />
        </span>
        <h1 className="text-xl font-black leading-tight">
          Esta cuenta es de {context.ownerName || 'otro Rabbitter'}
        </h1>
        <p className="text-xs leading-relaxed text-white/55">
          Vas a pagar la cuenta de otra persona
          {context.businessName ? ` en ${context.businessName}` : ''} por ${context.total.toFixed(2)} MXN.
          El pago quedará registrado a tu nombre y los Bunz de esta compra son para el dueño de la cuenta.
        </p>

        <label className="mt-1 flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#E91E63]"
          />
          <span className="text-[11px] leading-snug text-white/70">
            Entiendo que este pago es de otra persona y acepto los{' '}
            <a
              href="/legal/pago-terceros"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-pink-300 no-underline"
            >
              términos del pago por terceros
            </a>
            . Nadie puede obligarme a pagar una cuenta ajena.
          </span>
        </label>

        {acceptError ? (
          <p className="text-[11px] leading-snug text-red-300">{acceptError}</p>
        ) : null}

        <button
          type="button"
          disabled={!accepted || accepting}
          onClick={async () => {
            if (!accepted || accepting) return;
            setAccepting(true);
            setAcceptError(null);
            try {
              const headers = await PlatformBridge.getAuthHeaders();
              const res = await fetch('/api/pay/third-party/accept', {
                method: 'POST',
                headers: { ...(headers || {}), 'Content-Type': 'application/json' },
                body: JSON.stringify({ orderId }),
              });
              if (!res.ok) {
                setAcceptError('No pudimos registrar tu aceptación. Revisa tu conexión e intenta de nuevo.');
                return;
              }
              setConfirmed(true);
            } catch {
              setAcceptError('No pudimos registrar tu aceptación. Revisa tu conexión e intenta de nuevo.');
            } finally {
              setAccepting(false);
            }
          }}
          className="w-full rounded-2xl bg-[#E91E63] px-5 py-3.5 text-sm font-black text-white disabled:opacity-40"
        >
          {accepting ? 'Registrando…' : 'Aceptar y continuar'}
        </button>
        <button
          type="button"
          onClick={() => router.replace('/')}
          className="w-full rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-3 text-xs font-bold text-white/60"
        >
          Cancelar
        </button>
      </div>
    );
  }

  return (
    <div className="bg-[#0D0D15] min-h-screen flex items-center justify-center">
      <InAppPaySheet
        isOpen={!!orderId}
        onClose={() => router.replace('/')}
        orderId={orderId}
        total={0}
        businessName={context?.businessName || 'Tu cuenta en el local'}
        onPaid={() => {
          // Misma experiencia que el cobro desde el POS: nos quedamos en el
          // módulo (rating incluido) en lugar de saltar a la cartera.
        }}
      />
    </div>
  );
}

function FullScreenSpinner({ label }: { label: string }) {
  return (
    <div className="bg-[#0D0D15] min-h-screen flex items-center justify-center">
      <div className="text-center text-gray-500 text-xs">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-[#E91E63]" />
        {label}
      </div>
    </div>
  );
}

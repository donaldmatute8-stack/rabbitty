'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CreditCard, Copy, Link2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { PlatformBridge } from '@/lib/platform';

/**
 * Cobro LITE con tarjeta (monto libre).
 *
 * Genera una orden de monto libre y un enlace firmado; el cliente paga desde su
 * app escaneando el QR o abriendo el link. Sin POS ni menú.
 */

type ChargeResult = {
  orderId: string;
  total: number;
  subtotal: number;
  tax: number;
  payUrl: string;
};

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `k-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export default function BusinessChargePage() {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(newKey);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [charge, setCharge] = useState<ChargeResult | null>(null);
  const [copied, setCopied] = useState(false);
  // null = comprobando; false = no disponible (sin Connect o sin capacidad).
  const [available, setAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
        const bizRes = await fetch('/api/business', { headers: headers || undefined, cache: 'no-store' });
        const bizData = await bizRes.json().catch(() => null);
        const businessId = bizData?.business?.id;
        if (!businessId) {
          if (alive) setAvailable(false);
          return;
        }
        const capsRes = await fetch(
          `/api/pay/capabilities?businessId=${encodeURIComponent(businessId)}`,
          { cache: 'no-store' },
        );
        const caps = await capsRes.json().catch(() => null);
        if (alive) setAvailable(caps?.methods?.card?.available === true);
      } catch {
        if (alive) setAvailable(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const numericAmount = Number(amount.replace(',', '.')) || 0;

  const submit = async () => {
    if (loading) return;
    setError('');
    if (numericAmount < 10 || numericAmount > 5000) {
      setError('El monto debe estar entre $10 y $5,000.');
      return;
    }
    setLoading(true);
    try {
      const headers = await PlatformBridge.getAuthHeaders().catch(() => null);
      const res = await fetch('/api/business/lite/charge', {
        method: 'POST',
        headers: { ...(headers || {}), 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: numericAmount, description, idempotencyKey }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || 'No se pudo generar el cobro.');
        return;
      }
      setCharge({
        orderId: data.orderId,
        total: Number(data.total),
        subtotal: Number(data.subtotal),
        tax: Number(data.tax),
        payUrl: String(data.payUrl),
      });
    } catch {
      setError('Sin conexión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setCharge(null);
    setAmount('');
    setDescription('');
    setIdempotencyKey(newKey());
    setCopied(false);
  };

  const copy = async () => {
    if (!charge) return;
    try {
      await navigator.clipboard.writeText(charge.payUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin portapapeles: el link se ve en pantalla */
    }
  };

  return (
    <div
      className="px-6 pb-6 max-w-2xl mx-auto w-full"
      style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 16px) + 24px)' }}
    >
      <div>
        <h1 className="text-2xl font-black tracking-tight">Cobrar con tarjeta</h1>
        <p className="mt-1 text-sm text-gray-500">
          Genera un cobro y compártelo. El cliente paga desde su app con Rabbitty Pay.
        </p>
      </div>

      {available === null && (
        <p className="mt-6 text-sm text-gray-500">Verificando…</p>
      )}

      {available === false && (
        <div className="mt-6 rounded-3xl border border-gray-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm font-black text-gray-900">Cobro con tarjeta no disponible</p>
          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            Puedes seguir cobrando con Bunz desde el escáner.
          </p>
          <Link
            href="/business/scan"
            className="mt-4 inline-flex items-center justify-center rounded-2xl bg-black px-5 py-3 text-xs font-black text-white"
          >
            Ir a cobrar con Bunz
          </Link>
        </div>
      )}

      {available === true && !charge && (
        <div className="mt-5 space-y-3 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
          <label className="block">
            <span className="text-[11px] font-black uppercase tracking-wider text-gray-500">
              Monto
            </span>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
              <span className="text-lg font-black text-gray-400">$</span>
              <input
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 8));
                  setIdempotencyKey(newKey());
                }}
                inputMode="decimal"
                placeholder="150.00"
                className="w-full bg-transparent text-xl font-black text-gray-900 outline-none"
              />
              <span className="text-xs font-bold text-gray-400">MXN</span>
            </div>
          </label>

          <label className="block">
            <span className="text-[11px] font-black uppercase tracking-wider text-gray-500">
              Concepto (opcional)
            </span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value.slice(0, 120))}
              placeholder="Ej. Corte de cabello"
              className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none"
            />
          </label>

          <button
            type="button"
            onClick={() => void submit()}
            disabled={loading || numericAmount < 10}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-black px-4 py-3.5 text-sm font-black text-white transition-opacity disabled:opacity-40"
          >
            {loading ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <CreditCard className="h-4 w-4" />
            )}
            {loading ? 'Generando…' : 'Generar cobro'}
          </button>

          {error && (
            <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800">
              {error}
            </p>
          )}
        </div>
      )}

      {available === true && charge && (
        <div className="mt-5 space-y-4 rounded-3xl border border-gray-200 bg-white p-6 text-center shadow-sm">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-gray-500">
              Total a cobrar
            </p>
            <p className="mt-1 text-4xl font-black text-gray-900">
              ${charge.total.toFixed(2)}
            </p>
            <p className="mt-1 text-[11px] text-gray-500">
              IVA incluido · subtotal ${charge.subtotal.toFixed(2)} + IVA ${charge.tax.toFixed(2)}
            </p>
          </div>

          <div className="mx-auto w-fit rounded-2xl border border-gray-200 bg-white p-3">
            <QRCodeSVG value={charge.payUrl} size={200} includeMargin={false} />
          </div>

          <p className="text-xs text-gray-500">
            El cliente escanea el QR o abre el link y paga con su tarjeta.
          </p>

          <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
            <Link2 className="h-4 w-4 shrink-0 text-gray-400" />
            <span className="min-w-0 flex-1 truncate text-left text-[11px] text-gray-600">
              {charge.payUrl}
            </span>
            <button
              type="button"
              onClick={() => void copy()}
              className="flex shrink-0 items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-[10px] font-black text-gray-700"
            >
              <Copy className="h-3 w-3" />
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          <button
            type="button"
            onClick={reset}
            className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-xs font-black text-gray-700"
          >
            Nuevo cobro
          </button>
        </div>
      )}
    </div>
  );
}

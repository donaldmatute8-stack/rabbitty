import { callInternalCommand } from './internalPay';

/**
 * ── Checkout en sombra ──────────────────────────────────────────────────────
 *
 * Mientras el checkout vive en la app, el API recalcula lo mismo (`kind=
 * preview-checkout`, sin escribir) y aquí se comparan las cifras. Así se valida
 * el dominio del API con tráfico real antes de invertir la topología.
 *
 * Nunca cambia la respuesta del pedido: si el API no contesta, se marca
 * `unavailable` y el checkout sigue igual. El resultado viaja en la cabecera
 * `x-checkout-shadow` solo como diagnóstico.
 */
export type ShadowStatus = 'ok' | 'mismatch' | 'skipped' | 'unavailable';

export type ShadowLocal = {
  subtotal: number;
  tax: number;
  total: number;
  commissionCents: number;
};

export async function shadowCompareCheckout(input: {
  userId: string;
  branchId: string;
  itemsTotal: number;
  tip: number;
  deliveryFee: number;
  paymentMethod: string;
  local: ShadowLocal;
}): Promise<ShadowStatus> {
  const { local, userId, ...remoteInput } = input;

  // Timeout corto: la sombra no puede retrasar el pedido.
  const res = await callInternalCommand({ kind: 'preview-checkout', ...remoteInput }, userId, 900);
  if (!res || res.status !== 200 || !res.body?.success) return 'unavailable';

  const totals = res.body.totals as { subtotal?: number; tax?: number; total?: number } | undefined;
  const commission = res.body.commission as { cents?: number } | undefined;

  const diffs: string[] = [];
  if (Number(totals?.subtotal) !== local.subtotal) {
    diffs.push(`subtotal ${local.subtotal}→${totals?.subtotal}`);
  }
  if (Number(totals?.tax) !== local.tax) {
    diffs.push(`tax ${local.tax}→${totals?.tax}`);
  }
  if (Number(totals?.total) !== local.total) {
    diffs.push(`total ${local.total}→${totals?.total}`);
  }
  if (Number(commission?.cents) !== local.commissionCents) {
    diffs.push(`commission ${local.commissionCents}→${commission?.cents}`);
  }

  if (diffs.length > 0) {
    // Sin PII: solo cifras del pedido.
    console.error('[CHECKOUT_SHADOW_MISMATCH]', JSON.stringify({ diffs }));
    return 'mismatch';
  }
  return 'ok';
}

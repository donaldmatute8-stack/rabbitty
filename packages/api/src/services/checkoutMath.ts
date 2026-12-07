/**
 * ── Aritmética del checkout (dinero) ────────────────────────────────────────
 *
 * Extraído tal cual de `telegram-miniapp/src/app/api/pos/checkout/route.ts`.
 * Los precios del menú INCLUYEN IVA 16%: el desglose se deriva, nunca se suma.
 *
 * Regla de oro de este módulo: **no mejorar el redondeo**. Las expresiones se
 * copiaron literalmente (incluido `Math.round(n * 100) / 100`, sin EPSILON)
 * porque cualquier "mejora" cambia centavos reales. `checkoutMath.test.ts`
 * fija la equivalencia contra las fórmulas originales.
 */

export const TAX_RATE = 0.16;

/** Redondeo del checkout original (sin EPSILON, a propósito). */
export const r2 = (n: number) => Math.round(n * 100) / 100;

export interface DeliveryAddressData {
  street1: string;
  street2?: string;
  neighborhood?: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  phone?: string;
  notes?: string;
  lat?: number;
  lng?: number;
}

/**
 * Dirección estructurada de entrega. Uber Direct (y cualquier proveedor serio)
 * necesita campos separados, no una línea de texto. `text` se conserva para
 * mostrar/WhatsApp/seguimiento.
 */
export function normalizeDeliveryAddress(
  raw: unknown,
  fallbackText?: string,
): { text: string; data: DeliveryAddressData } | null {
  const a = (raw ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof a[k] === 'string' ? (a[k] as string).trim() : '');
  const num = (k: string) =>
    typeof a[k] === 'number' && Number.isFinite(a[k]) ? (a[k] as number) : undefined;

  const street1 = str('street1');
  const city = str('city');
  const state = str('state');
  const zip = str('zip');

  // Si no viene estructurada, aceptamos el texto libre (compatibilidad) como calle.
  if (!street1 && fallbackText) {
    return {
      text: fallbackText.trim().slice(0, 300),
      data: {
        street1: fallbackText.trim().slice(0, 200),
        city: city || '',
        state: state || '',
        zip: zip || '',
        country: (str('country') || 'MX').toUpperCase(),
      },
    };
  }

  if (street1.length < 4 || city.length < 3 || state.length < 2 || zip.length < 4) return null;

  const data: DeliveryAddressData = {
    street1,
    street2: str('street2') || undefined,
    neighborhood: str('neighborhood') || undefined,
    city,
    state,
    zip,
    country: (str('country') || 'MX').toUpperCase(),
    phone: str('phone') || undefined,
    notes: str('notes') || undefined,
    lat: num('lat'),
    lng: num('lng'),
  };

  const text = [
    data.street1,
    data.street2,
    data.neighborhood ? `Col. ${data.neighborhood}` : '',
    `${data.city}, ${data.state} ${data.zip}`,
  ]
    .filter(Boolean)
    .join(', ');

  return { text: text.slice(0, 300), data };
}

/**
 * Totales de una orden nueva: los precios ya incluyen IVA, así que el subtotal
 * y el impuesto se derivan del total con IVA. `total` suma propina y envío.
 */
export function computeOrderTotals(input: {
  itemsTotal: number;
  tip?: number;
  deliveryFee?: number;
}): { subtotal: number; tax: number; total: number } {
  const itemsTotal = input.itemsTotal;
  const tip = Number(input.tip) || 0;
  const deliveryFee = Number(input.deliveryFee) || 0;
  return {
    subtotal: r2(itemsTotal / (1 + TAX_RATE)),
    tax: r2(itemsTotal - itemsTotal / (1 + TAX_RATE)),
    total: r2(itemsTotal + tip + deliveryFee),
  };
}

/** Totales al acumular platillos en una comanda (misma regla, total ya con IVA). */
export function computeAccumulatedTotals(itemsTotal: number): {
  subtotal: number;
  tax: number;
  total: number;
} {
  const newTotal = r2(itemsTotal);
  return {
    subtotal: r2(newTotal / (1 + TAX_RATE)),
    tax: r2(newTotal - newTotal / (1 + TAX_RATE)),
    total: newTotal,
  };
}

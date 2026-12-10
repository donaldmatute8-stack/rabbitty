/**
 * ── Capacidades por negocio ─────────────────────────────────────────────────
 *
 * Un afiliado usa solo lo que necesita. El modelo (POS/LITE) define los
 * defaults; el nicho puede activar módulos (membresías, reservas) y God puede
 * sobrescribir por negocio en `ownedBusinesses.capabilities`.
 *
 * Regla del ecosistema: **dar, cobrar y canjear Bunz están siempre activos**,
 * sea LITE o POS. Lo que se negocia es el cobro con tarjeta y los módulos.
 */

export type BusinessCapabilities = {
  /** Acreditar Bunz al Rabbitter (escáner o pago automático). */
  points: boolean;
  /** Cobrar con Bunz (escáner). Siempre activo. */
  bunzPay: boolean;
  /** Cobrar con tarjeta (Rabbitty Pay). Requiere sucursal + Connect. */
  rabbityPay: boolean;
  /** Publicar ofertas canjeables. */
  offers: boolean;
  /** Validar canjes. Siempre activo. */
  canjes: boolean;
  memberships: boolean;
  reservations: boolean;
  /** Catálogo de servicios y agenda de citas. */
  services: boolean;
  /** Bandeja de pedidos (app propia y agregadores). */
  orders: boolean;
};

const ALWAYS_ON: Pick<BusinessCapabilities, "points" | "bunzPay" | "canjes" | "offers"> = {
  points: true,
  bunzPay: true,
  canjes: true,
  offers: true,
};

const KNOWN_KEYS = new Set<keyof BusinessCapabilities>([
  "points",
  "bunzPay",
  "rabbityPay",
  "offers",
  "canjes",
  "memberships",
  "reservations",
  "services",
  "orders",
]);

export function defaultCapabilities(
  participationModel: string | null | undefined,
  nicheCapabilities?: Record<string, unknown> | null,
): BusinessCapabilities {
  const isLite = participationModel === "LITE";
  const niche = (nicheCapabilities ?? {}) as Record<string, unknown>;
  return {
    ...ALWAYS_ON,
    // Un LITE puede cobrar con tarjeta solo si se le aprueba; por defecto no.
    rabbityPay: !isLite,
    memberships: niche.memberships === true,
    reservations: niche.reservations === true || niche.bookings === true,
    // Citas/servicios solo si el nicho los declara.
    services: niche.services === true || niche.appointments === true,
    // La bandeja de pedidos aplica a cualquier modelo: app y agregadores.
    orders: true,
  };
}

export function resolveBusinessCapabilities(input: {
  participationModel?: string | null;
  capabilities?: Record<string, unknown> | null;
  nicheCapabilities?: Record<string, unknown> | null;
}): BusinessCapabilities {
  const base = defaultCapabilities(input.participationModel, input.nicheCapabilities);
  const overrides = input.capabilities ?? {};
  const out: BusinessCapabilities = { ...base };

  for (const [key, value] of Object.entries(overrides)) {
    if (!KNOWN_KEYS.has(key as keyof BusinessCapabilities)) continue;
    if (typeof value !== "boolean") continue;
    out[key as keyof BusinessCapabilities] = value;
  }

  // Invariantes del ecosistema: nunca se apagan.
  out.points = true;
  out.bunzPay = true;
  out.canjes = true;
  return out;
}

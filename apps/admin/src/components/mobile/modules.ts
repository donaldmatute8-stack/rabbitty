import {
  BarChart3,
  CalendarCheck,
  ClipboardList,
  Home,
  Package,
  Settings,
  Ticket,
  Users,
  UsersRound,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

/**
 * ── Módulos del admin móvil ─────────────────────────────────────────────────
 *
 * El servidor decide qué módulos existen (`mobileModules`); esta tabla solo
 * traduce la clave a una ruta móvil. Las rutas viven bajo `/m` para no reusar
 * las pantallas de escritorio. `null` = todavía no hay pantalla móvil y la
 * tarjeta manda al admin completo.
 */

export type MobileModuleMeta = {
  href: string;
  label: string;
  hint: string;
  Icon: LucideIcon;
};

export const MOBILE_MODULES: Record<string, MobileModuleMeta> = {
  home: { href: "/m", label: "Inicio", hint: "Resumen del día", Icon: Home },
  orders: { href: "/m/orders", label: "Pedidos", hint: "Cola de cocina", Icon: ClipboardList },
  catalog: { href: "/m/catalog", label: "Catálogo", hint: "Productos y disponibilidad", Icon: UtensilsCrossed },
  inventory: { href: "/m/inventory", label: "Inventario", hint: "Stock y alertas", Icon: Package },
  staff: { href: "/m/team", label: "Equipo", hint: "Personal y roles", Icon: Users },
  clients: { href: "/m/clients", label: "Clientes", hint: "Audiencias y segmentos", Icon: UsersRound },
  reports: { href: "/m/reports", label: "Reportes", hint: "Ventas del día", Icon: BarChart3 },
  bookings: { href: "/m/bookings", label: "Reservas", hint: "Agenda del día", Icon: CalendarCheck },
  memberships: { href: "/m/memberships", label: "Membresías", hint: "Planes y miembros", Icon: Ticket },
  settings: { href: "/m/settings", label: "Configuración", hint: "Negocio y seguridad", Icon: Settings },
  // Alias de nicho: servicios usan la misma pantalla de catálogo.
  services: { href: "/m/catalog", label: "Servicios", hint: "Servicios y precios", Icon: UtensilsCrossed },
};

/** Bottom nav: se filtra por las capacidades reales del tenant. */
export const MOBILE_NAV_KEYS = ["home", "orders", "catalog", "inventory"] as const;

export function moduleMeta(key: string): MobileModuleMeta | null {
  return MOBILE_MODULES[key] ?? null;
}

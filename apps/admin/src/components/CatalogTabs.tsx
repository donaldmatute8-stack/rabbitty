"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/menu", label: "Menú" },
  { href: "/recipes", label: "Recetas" },
  { href: "/inventory", label: "Inventario" },
  { href: "/purchases", label: "Compras" },
  { href: "/suppliers", label: "Proveedores" },
  { href: "/store", label: "Tienda" },
  { href: "/pricing", label: "Precios" },
  { href: "/menu-boards", label: "Menú TV" },
];

/**
 * Pestañas internas de Carta & Productos: unifica las 8 pantallas existentes
 * sin cambiar sus rutas ni su lógica.
 */
export function CatalogTabs() {
  const pathname = usePathname();
  return (
    <nav className="adm-tabs" aria-label="Carta y productos">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={`adm-tab ${pathname === tab.href ? "is-active" : ""}`}
          aria-current={pathname === tab.href ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

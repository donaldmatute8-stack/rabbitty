"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/reports", label: "Inteligencia Financiera" },
  { href: "/reports/audit", label: "Cuadre & Auditoría" },
];

/**
 * Navegación interna de Reportes: mantiene Inteligencia Financiera (interactiva)
 * y el Reporte Oficial de Auditoría (imprimible) como vistas separadas pero
 * unificadas en una sola barra de pestañas.
 */
export function ReportsTabs() {
  const pathname = usePathname();
  return (
    <nav className="adm-tabs no-print" aria-label="Reportes financieros">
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

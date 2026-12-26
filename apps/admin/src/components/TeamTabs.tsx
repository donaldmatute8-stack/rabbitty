"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/staff", label: "Personal & roles" },
  { href: "/staff/shifts", label: "Turnos y reloj" },
  { href: "/settings/terminals", label: "Terminales POS" },
  { href: "/settings/checkin", label: "Reloj checador" },
];

/**
 * Pestañas internas del módulo Equipo & dispositivos.
 * Mantiene las 4 pantallas existentes cableadas y reduce la navegación del sidebar.
 */
export function TeamTabs() {
  const pathname = usePathname();
  return (
    <nav className="adm-tabs" aria-label="Equipo y dispositivos">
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

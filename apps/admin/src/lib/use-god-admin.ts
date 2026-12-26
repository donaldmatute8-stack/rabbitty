"use client";

import { useEffect, useState } from "react";

export type GodAdminState = {
  isGod: boolean;
  impersonating: string | null;
};

/**
 * Detecta en cliente si la sesión es God Admin con 2FA verificada y si hay una
 * impersonación de tenant activa. Se usa para separar la navegación de God
 * Admin (y el botón independiente de Tenants) del panel de operación normal.
 */
export function useGodAdmin(): GodAdminState {
  const [state, setState] = useState<GodAdminState>({ isGod: false, impersonating: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [twoFa, imp] = await Promise.all([
          fetch("/api/auth/2fa/verify").then((r) => r.json()),
          fetch("/api/admin/impersonate").then((r) => r.json()),
        ]);
        if (cancelled) return;
        setState({
          isGod: Boolean(twoFa?.required && twoFa?.verified),
          impersonating: imp?.impersonating?.businessName ?? null,
        });
      } catch {
        // sin sesión / sin red — vista normal
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

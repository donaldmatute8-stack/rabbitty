import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@rabbitty/auth";
import { getEnv } from "@/env";
import {
  GOD_2FA_COOKIE,
  isGodAdminIdentity,
  verifyGod2faCookieValue,
} from "@rabbitty/api/services/god2fa";
import { isMobileAdminEnabled } from "@rabbitty/api/services/mobileAdmin";
import { MobileShell } from "@/components/mobile/MobileShell";
import { BusinessConsentGate } from "@/components/BusinessConsentGate";

export const dynamic = "force-dynamic";

/**
 * Admin móvil de respaldo (Fase 1/2).
 *
 * Misma sesión que el admin. Abierto a dueños y gerentes de negocios
 * aprobados/verificados (no sandbox); los pilotos sandbox entran por
 * `MOBILE_ADMIN_TENANTS`. `MOBILE_ADMIN_KILL_SWITCH=1` apaga `/m` sin desplegar.
 * El negocio y el rol se validan en `mobileAdmin.capabilities`.
 */
export default async function MobileAdminLayout({ children }: { children: React.ReactNode }) {
  if (!isMobileAdminEnabled()) {
    redirect("/");
  }

  getEnv();
  const session = await auth();
  if (!session) redirect("/login");

  // God Admin conserva su gate 2FA aunque entre por /m.
  if (isGodAdminIdentity(session.user?.email, session.user?.name)) {
    const cookieStore = await cookies();
    if (!verifyGod2faCookieValue(cookieStore.get(GOD_2FA_COOKIE)?.value)) {
      redirect("/verify-2fa");
    }
  }

  return (
    <MobileShell>
      {children}
      <BusinessConsentGate />
    </MobileShell>
  );
}

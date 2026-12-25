import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@rabbitty/auth";
import { DashboardClientWrapper } from "../../components/DashboardClientWrapper";
import { InAppNotificationsBanner } from "../../components/InAppNotificationsBanner";
import { OnboardingGate } from "../../components/OnboardingGate";
import { BusinessConsentGate } from "../../components/BusinessConsentGate";
import { getEnv } from "@/env";
import { isGodAdminIdentity, verifyGod2faCookieValue, GOD_2FA_COOKIE } from "@rabbitty/api/services/god2fa";
import { getCoreDb } from "@rabbitty/api/db";
import { users } from "@rabbitty/database-core";
import { eq } from "drizzle-orm";
import {
  ADMIN_2FA_COOKIE,
  admin2faEnforced,
  verifyAdmin2fa,
} from "@/lib/admin2fa";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  getEnv();
  const session = await auth();
  if (!session) {
    redirect("/login");
  }

  // ── Gate 2FA God Admin: identidad allowlist exige verificación (TOTP/passkey) ──
  if (isGodAdminIdentity(session.user?.email, session.user?.name)) {
    const cookieStore = await cookies();
    const verified = verifyGod2faCookieValue(cookieStore.get(GOD_2FA_COOKIE)?.value);
    if (!verified) {
      redirect("/verify-2fa");
    }
  }

  // ── Gate 2FA Admin/Afiliado (opt-in por entorno) ──
  // Se activa con ADMIN_2FA_ENFORCE=1 para poder probarlo y revertir sin
  // desplegar. God Admin tiene su propio gate arriba.
  if (admin2faEnforced() && !isGodAdminIdentity(session.user?.email, session.user?.name)) {
    const cookieStore = await cookies();
    const userId = (session.user as { id?: string } | undefined)?.id;
    const email = session.user?.email?.trim().toLowerCase();
    const db = getCoreDb();
    let row:
      | { id: string; role: string | null; requireTotpForLogin: boolean | null; totpEnabled: boolean | null }
      | undefined;
    if (userId) {
      [row] = await db
        .select({
          id: users.id,
          role: users.role,
          requireTotpForLogin: users.requireTotpForLogin,
          totpEnabled: users.totpEnabled,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
    }
    if (!row && email) {
      [row] = await db
        .select({
          id: users.id,
          role: users.role,
          requireTotpForLogin: users.requireTotpForLogin,
          totpEnabled: users.totpEnabled,
        })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
    }
    const must2fa = Boolean(row && (row.role === "ADMIN" || row.requireTotpForLogin === true));
    if (must2fa && row) {
      // Sin TOTP configurado: primero se enrola (QR) y luego verifica.
      if (!row.totpEnabled) redirect("/setup-2fa");
      if (!verifyAdmin2fa(cookieStore.get(ADMIN_2FA_COOKIE)?.value, row.id)) {
        redirect("/auth/2fa");
      }
    }
  }

  return (
    <DashboardClientWrapper>
      <InAppNotificationsBanner />
      <OnboardingGate>{children}</OnboardingGate>
      {/* Aceptación del afiliado: bloquea hasta aceptar la versión vigente. */}
      <BusinessConsentGate />
    </DashboardClientWrapper>
  );
}

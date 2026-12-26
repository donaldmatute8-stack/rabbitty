'use client';

import { Suspense } from 'react';
import PhoneAuthFlow from '@/features/auth/PhoneAuthFlow';

/**
 * Acceso regular del Portal de Negocio (web/TMA): OTP por correo/teléfono,
 * canal Telegram si está vinculado y Face ID/PIN si hay fast-login.
 *
 * En iOS/Android nativo el layout de /business redirige a / antes de
 * renderizar (App Store 2.1/3.1.1): el binario es app de consumo.
 */
export default function BusinessLoginPage() {
  return (
    <Suspense
      fallback={
        <div
          className="min-h-[100dvh] flex items-center justify-center"
          style={{ background: 'var(--bg-primary, #0A0A0A)' }}
        >
          <div className="w-8 h-8 rounded-full border-2 border-[#E91E63]/30 border-t-[#E91E63] animate-spin" />
        </div>
      }
    >
      <PhoneAuthFlow mode="login" variant="business" />
    </Suspense>
  );
}

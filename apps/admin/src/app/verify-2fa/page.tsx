"use client";

import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { ShieldCheck, Lock, ArrowRight, Fingerprint, Loader2 } from "lucide-react";
import { Button, Input, cn } from "@rabbitty/ui";
import {
  getNativeBiometrics,
  hasDeviceToken,
  nativeBiometricsAvailable,
  readDeviceTokenWithBiometrics,
  storeDeviceToken,
} from "@/lib/native-biometrics";
import { useBiometricLabel } from "@/lib/biometric-label";

export default function Verify2FAPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<{ required: boolean; verified: boolean; totpConfigured: boolean } | null>(null);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const bioLabel = useBiometricLabel();
  // El WebView nativo de Mac (WKWebView) no expone WebAuthn. Touch ID del Mac
  // sólo funciona en Safari/Chrome o en el iPhone; aquí usamos TOTP.
  const [supportsWebAuthn, setSupportsWebAuthn] = useState(false);
  // Puente nativo (build 1.4+): si el binario lo trae y el dispositivo tiene
  // biometría, se puede entrar con Touch ID/Face ID sin teclear el código.
  const [nativeBio, setNativeBio] = useState<{ available: boolean; biometryType: string }>({
    available: false,
    biometryType: "none",
  });
  const [hasStoredToken, setHasStoredToken] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const b64 = (bytes: Uint8Array) => {
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  };

  useEffect(() => {
    setSupportsWebAuthn(
      typeof window !== "undefined" &&
      Boolean(window.PublicKeyCredential) &&
      Boolean(navigator.credentials?.get),
    );

    void (async () => {
      const bio = await nativeBiometricsAvailable();
      setNativeBio(bio);
      if (bio.available && getNativeBiometrics()) {
        setHasStoredToken(await hasDeviceToken());
      }
    })();
  }, []);

  useEffect(() => {
    fetch("/api/auth/2fa/verify")
      .then((r) => r.json())
      .then((d) => {
        setStatus(d);
        if (d.verified) window.location.href = "/";
      })
      .catch(() => setStatus({ required: true, verified: false, totpConfigured: true }));
  }, []);

  useEffect(() => {
    if (code.length === 6 && !loading) void submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const submit = async () => {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (data.success) {
        // Si el binario trae el puente nativo, guardamos un token de dispositivo
        // en el Keychain: la próxima entrada se resuelve con Touch ID/Face ID.
        try {
          if (nativeBio.available && getNativeBiometrics()) {
            const enrolled = await fetch("/api/auth/2fa/device", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "enroll" }),
            }).then((r) => r.json());
            if (enrolled?.success && enrolled?.token) await storeDeviceToken(enrolled.token);
          }
        } catch {
          /* sin puente nativo: TOTP manda */
        }
        window.location.href = "/";
        return;
      }
      setError(data.error || "Código incorrecto");
      setCode("");
      inputRef.current?.focus();
    } catch {
      setError("Error de red");
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const unlockWithPasskey = async () => {
    if (!supportsWebAuthn) {
      setError("Esta app nativa no expone biometría web. Usa el código de 6 dígitos de tu app de autenticación.");
      return;
    }
    const email = 'marco.munoz9@gmail.com';
    setPasskeyLoading(true);
    setError('');
    try {
      // 1. Options del server (trpc — passkeys del god admin)
      const optRes = await fetch('/api/auth/2fa/passkey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unlock_options', email }),
      });
      const optData = await optRes.json();
      if (!optData?.success) throw new Error(optData?.error || 'Sin passkeys. Regístrala en Configuración → Seguridad.');

      const cred = (await navigator.credentials.get({
        publicKey: {
          challenge: Uint8Array.from(atob(optData.challenge.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
          userVerification: 'required',
          timeout: 60000,
          rpId: window.location.hostname,
          allowCredentials: (optData.allowCredentialIds || []).map((id: string) => ({ type: 'public-key', id: Uint8Array.from(atob(id.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), transports: ['internal'] as AuthenticatorTransport[] })),
        },
      })) as PublicKeyCredential | null;
      if (!cred) throw new Error('Sin credencial');
      const pk = cred as PublicKeyCredential;
      const resp = pk.response as unknown as AuthenticatorAssertionResponse;

      const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

      // 3. Verificación server-side (systemSettings — mismo almacén que el registro)
      const verRes = await fetch('/api/auth/2fa/passkey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unlock_verify',
          email,
          credentialId: b64url(new Uint8Array(pk.rawId)),
          authenticatorData: b64url(new Uint8Array(resp.authenticatorData)),
          clientDataJSON: b64url(new Uint8Array(resp.clientDataJSON)),
          signature: b64url(new Uint8Array(resp.signature)),
        }),
      });
      const verData = await verRes.json();
      if (!verData?.success) throw new Error(verData?.error || 'Verificación fallida');
      window.location.href = '/';
    } catch (err: unknown) {
      const m = err instanceof Error ? err.message : 'Error';
      setError(m.includes('NotAllowed') ? 'Biometría cancelada' : m);
    } finally {
      setPasskeyLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#050508] p-6">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm rounded-[2rem] border border-white/10 bg-[#0e0e14] p-8 shadow-2xl"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="p-4 rounded-2xl bg-linear-to-br from-pink-600/20 to-purple-600/20 border border-pink-500/30">
            <ShieldCheck className="h-8 w-8 text-pink-400" />
          </div>
          <h1 className="text-xl font-black text-white">Verificación God Admin</h1>
          <p className="text-xs text-gray-400 leading-relaxed">
            Tu cuenta requiere doble factor. Ingresa el código de 6 dígitos de tu app de autenticación.
          </p>
        </div>

        <div className="mt-6 space-y-3">
          <Input
            ref={inputRef as never}
            autoFocus
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="••••••"
            className="text-center text-2xl font-black tracking-[0.5em] h-14 bg-black/60 border-white/15 text-white"
          />

          {error && <p className="text-[11px] font-bold text-rose-400 text-center">{error}</p>}

          <Button
            onClick={submit}
            disabled={code.length !== 6 || loading}
            className="w-full h-12 rounded-xl bg-linear-to-r from-pink-600 to-purple-600 font-black text-white shadow-lg cursor-pointer disabled:opacity-40"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4 mr-1" />}
            {loading ? "Verificando..." : "Verificar y Entrar"}
          </Button>

          <div className="flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[10px] font-bold text-gray-500 uppercase">o</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          {nativeBio.available && hasStoredToken ? (
            <Button
              variant="secondary"
              onClick={async () => {
                setBioLoading(true);
                setError("");
                try {
                  const token = await readDeviceTokenWithBiometrics();
                  if (!token) {
                    setError("No se pudo validar la biometría. Usa el código de 6 dígitos.");
                    return;
                  }
                  const res = await fetch("/api/auth/2fa/device", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "redeem", token }),
                  }).then((r) => r.json());
                  if (res?.success) {
                    window.location.href = "/";
                    return;
                  }
                  setError(res?.error || "Token inválido. Usa el código de 6 dígitos.");
                } catch {
                  setError("Error de biometría. Usa el código de 6 dígitos.");
                } finally {
                  setBioLoading(false);
                }
              }}
              disabled={bioLoading}
              className={cn(
                "w-full h-11 rounded-xl bg-white/5 border border-white/10 font-bold text-gray-200 hover:bg-white/10 cursor-pointer disabled:opacity-40"
              )}
            >
              {bioLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4 mr-1 text-cyan-400" />}
              {bioLoading
                ? "Esperando biometría…"
                : nativeBio.biometryType === "face"
                  ? `Entrar con ${bioLabel}`
                  : "Entrar con Touch ID"}
            </Button>
          ) : supportsWebAuthn ? (
            <Button
              variant="secondary"
              onClick={unlockWithPasskey}
              disabled={passkeyLoading}
              className={cn(
                "w-full h-11 rounded-xl bg-white/5 border border-white/10 font-bold text-gray-200 hover:bg-white/10 cursor-pointer disabled:opacity-40"
              )}
            >
              {passkeyLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4 mr-1 text-cyan-400" />}
              {passkeyLoading ? "Esperando biometría..." : `Usar ${bioLabel} (passkey)`}
            </Button>
          ) : (
            <div className="m-0 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-center text-[11px] font-bold text-amber-300">
              Esta app nativa no expone biometría web. Usa el código de 6 dígitos
              de tu app de autenticación.
              <a href="/biometric-check" className="mt-1 block text-[10px] text-cyan-300 underline">
                Ver diagnóstico del WebView
              </a>
            </div>
          )}

          {status && !status.totpConfigured && (
            <p className="text-[11px] text-amber-400 text-center font-bold">
              ⚠️ El servidor no tiene GOD_ADMIN_TOTP_SECRET configurado.
            </p>
          )}
        </div>

        <p className="mt-6 text-[10px] text-gray-600 text-center leading-relaxed">
          Código de un solo uso con ventana de 30s · 8 intentos cada 5 min · Sesión 2FA válida por 12h
        </p>
      </motion.div>
    </div>
  );
}

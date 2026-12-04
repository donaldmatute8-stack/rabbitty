"use client";

/**
 * UI de enrolamiento TOTP. Vive separada de `page.tsx` (server) para no usar
 * `useSession`: este panel no monta SessionProvider y el hook lanzaba.
 */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, QrCode, Check } from "lucide-react";
import { Button, Input, Card, toast } from "@rabbitty/ui";
import { trpc } from "../../lib/trpc-client";

export default function Setup2faClient() {
  const router = useRouter();
  const [secretData, setSecretData] = useState<{ qrCodeDataUrl: string; secret: string } | null>(null);
  const [code, setCode] = useState("");

  const requirement = trpc.totp.checkRequirement.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const generate = trpc.totp.generateSecret.useMutation({
    onError: (e: any) => toast.error(e.message),
  });
  const enable = trpc.totp.verifyAndEnable.useMutation({
    onError: (e: any) => toast.error(e.message),
  });

  useEffect(() => {
    if (requirement.error) router.replace("/login");
  }, [requirement.error, router]);

  // Si ya tenía TOTP, no hay nada que enrolar: se marca la sesión y se entra.
  useEffect(() => {
    if (!requirement.data?.totpEnabled) return;
    let alive = true;
    void fetch("/api/auth/2fa/session", { method: "POST" })
      .catch(() => {})
      .finally(() => {
        if (alive) router.replace("/");
      });
    return () => {
      alive = false;
    };
  }, [requirement.data?.totpEnabled, router]);

  const start = async () => {
    try {
      const data = await generate.mutateAsync();
      setSecretData({ qrCodeDataUrl: data.qrCodeDataUrl, secret: data.secret });
    } catch {
      /* el toast ya mostró el error */
    }
  };

  const confirm = async () => {
    try {
      await enable.mutateAsync({ code });
      await fetch("/api/auth/2fa/session", { method: "POST" }).catch(() => {});
      toast.success("2FA activada. Bienvenido de vuelta.");
      router.replace("/");
    } catch {
      /* el toast ya mostró el error */
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-black p-4 text-white">
      <Card className="w-full max-w-md border border-white/10 bg-white/5 p-8 backdrop-blur-xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-pink-500/20 bg-pink-500/10 text-pink-400">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-black">Activa el segundo factor</h1>
          <p className="mt-1 text-xs leading-relaxed text-gray-400">
            Tu cuenta necesita una app de autenticación (Google Authenticator, Authy o 1Password) para
            entrar al panel. Solo toma un minuto.
          </p>
        </div>

        {!secretData ? (
          <Button className="w-full" onClick={() => void start()} disabled={generate.isPending}>
            <QrCode className="h-4 w-4" />
            {generate.isPending ? "Generando…" : "Generar código QR"}
          </Button>
        ) : (
          <div className="space-y-4 text-center">
            <p className="text-sm text-gray-300">Escanea el QR con tu app de autenticación</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={secretData.qrCodeDataUrl}
              alt="Código QR para configurar 2FA"
              className="mx-auto h-48 w-48 rounded-2xl bg-white p-2"
            />
            <p className="break-all rounded bg-white/5 p-2 font-mono text-[11px] text-gray-500">
              {secretData.secret}
            </p>
            <div className="mx-auto flex max-w-xs gap-2">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="Código de 6 dígitos"
                maxLength={6}
                className="text-center font-mono text-lg tracking-[0.3em]"
              />
              <Button size="sm" onClick={() => void confirm()} disabled={enable.isPending || code.length !== 6}>
                <Check className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-[10px] text-gray-500">
              Si pierdes el dispositivo, pide al founder que restablezca tu 2FA desde el panel God.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}

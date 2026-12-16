"use client";

/**
 * ── Nombre real del biométrico del dispositivo ─────────────────────────────
 *
 * El panel decía "Face ID" en todas partes, incluso en una Mac con Touch ID o en
 * un Windows con Hello. Eso confunde: el botón promete algo que el equipo no
 * tiene y el usuario busca un ajuste que no existe.
 *
 * No hay API web que diga "este equipo usa Touch ID": la información más fina
 * que exponen los navegadores es `isUserVerifyingPlatformAuthenticatorAvailable`
 * (sí/no). Así que se infiere por plataforma:
 *
 *  - macOS → Touch ID (los Mac con Face ID no existen; el iPhone/iPad sí).
 *  - iPadOS se hace pasar por Mac en el userAgent: se detecta por `maxTouchPoints`.
 *    En iPad el diálogo del sistema dice Face ID o Touch ID según el modelo, y
 *    desde la web no se puede distinguir: se muestra "Face ID / Touch ID".
 *  - Windows → Windows Hello. Android → huella o rostro.
 *  - Si no se reconoce → "biometría", que nunca miente.
 *
 * `useBiometricKind` existe para no romper la hidratación: en el servidor no hay
 * `navigator`, así que arranca en "generic" y se corrige en el primer efecto.
 */

import { useEffect, useState } from "react";

export type BiometricKind = "touch" | "face" | "windows-hello" | "fingerprint" | "generic";

export function detectBiometricKind(): BiometricKind {
  if (typeof navigator === "undefined") return "generic";
  const ua = navigator.userAgent || "";
  const touchPoints = (navigator as Navigator & { maxTouchPoints?: number }).maxTouchPoints ?? 0;

  // iPadOS 13+ se presenta como "Macintosh"; el tacto lo delata.
  const isIPad = /Macintosh/.test(ua) && touchPoints > 1;
  if (/iPhone|iPad|iPod/.test(ua) || isIPad) return "face";
  if (/Macintosh|Mac OS X/.test(ua)) return "touch";
  if (/Windows/.test(ua)) return "windows-hello";
  if (/Android/.test(ua)) return "fingerprint";
  return "generic";
}

export function labelFor(kind: BiometricKind): string {
  switch (kind) {
    case "touch":
      return "Touch ID";
    case "face":
      // iPad: el sistema decide entre Face ID y Touch ID según el modelo.
      return "Face ID / Touch ID";
    case "windows-hello":
      return "Windows Hello";
    case "fingerprint":
      return "huella o rostro";
    default:
      return "biometría";
  }
}

/** Etiqueta lista para un botón: "Activar Touch ID", "Entrar con biometría"… */
export function useBiometricKind(): BiometricKind {
  const [kind, setKind] = useState<BiometricKind>("generic");
  useEffect(() => {
    setKind(detectBiometricKind());
  }, []);
  return kind;
}

export function useBiometricLabel(): string {
  return labelFor(useBiometricKind());
}

/** Frase para párrafos: menciona el del equipo y deja claro que hay alternativas. */
export function useBiometricHint(): string {
  const kind = useBiometricKind();
  if (kind === "generic") return "biometría (huella, rostro o Windows Hello)";
  if (kind === "face") return "Face ID o Touch ID según el iPad/iPhone";
  return labelFor(kind);
}

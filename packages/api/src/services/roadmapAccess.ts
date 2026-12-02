import { isGodAdminIdentity } from "./god2fa";

/**
 * ── Acceso al roadmap privado ───────────────────────────────────────────────
 *
 * La landing `/roadmap` es pública (noindex) y muestra solo lo marcado como
 * público. El tablero completo vive en `admin.rabbitty.me/roadmap` y requiere:
 * - Sesión de admin.
 * - Correo en `ROADMAP_PRIVATE_EMAILS` (colaboradores) o identidad God Admin.
 *
 * No hay enlaces en el sidebar: la ruta existe, pero no se anuncia.
 */

const EDITOR_EMAILS_ENV = "ROADMAP_PRIVATE_EMAILS";

export function roadmapEditorEmails(): string[] {
  return (process.env[EDITOR_EMAILS_ENV] ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isRoadmapEditor(email?: string | null): boolean {
  const normalized = (email ?? "").trim().toLowerCase();
  if (!normalized) return false;
  if (isGodAdminIdentity(normalized)) return true;
  return roadmapEditorEmails().includes(normalized);
}

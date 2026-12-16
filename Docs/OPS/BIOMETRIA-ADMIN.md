# Biometría del admin: etiqueta real y QR solo si se pide

## Lo que estaba mal (16 dic 2026)

| Síntoma | Causa |
|---|---|
| El banner decía "Activar Face ID" en una Mac con Touch ID | Texto fijo, sin mirar la plataforma |
| Al entrar con biometría salía el QR de Apple en vez de Touch ID | `navigator.credentials.get` sin pista de autenticador local; y passkeys de otro dominio se ofrecían igual |
| Tras cancelar aparecía el selector de guardar passkey | El flujo de registro es el de Chrome; el botón no distinguía crear vs. entrar |

## Qué cambió

1. **Etiqueta por plataforma** (`apps/admin/src/lib/biometric-label.ts`):
   macOS → Touch ID, iPad/iPhone → Face ID / Touch ID, Windows → Windows Hello,
   Android → huella o rostro, resto → biometría. Se usa en banner, login,
   verificación 2FA, tarjeta de negocio y mensajes de configuración.
   La detección corre en un efecto para no romper la hidratación.

2. **Entrar: primero el sensor del equipo**
   - Intento 1: `authenticatorAttachment: "platform"` + `allowCredentials` con
     `transports: ["internal"]`.
   - Intento 2 (solo si el primero falla): passkey descubrible, sin lista.
   - El QR de "usa un dispositivo" solo aparece como **botón explícito** después
     de fallar. Ya no es una sorpresa.

3. **Dominio de la passkey** (`passkey-login/route.ts` + registro):
   cada passkey guarda `rpId` y `origin`. Si las registradas son de otro dominio,
   el servidor responde con un mensaje claro ("se registraron para X, no para Y")
   en vez de dejar que el navegador ofrezca el QR.

4. **Diagnóstico** en `/biometric-check`: muestra el biométrico detectado, cuántas
   passkeys hay, cuántas sirven para el dominio actual y cuál es su dominio.

## Qué hacer tras desplegar

1. Abrir `/biometric-check`. Si "Dominio de las passkeys" dice `sin registrar`,
   es una passkey vieja: funciona igual, pero conviene re-registrarla.
2. Si dice otro dominio, re-registrar en **Configuración → Seguridad**.
3. Probar "Entrar con Touch ID": debe abrir el diálogo del sistema, sin QR.

## Estado

Código listo y `tsc --noEmit` en 0. **No desplegado** (el admin vive en Railway).

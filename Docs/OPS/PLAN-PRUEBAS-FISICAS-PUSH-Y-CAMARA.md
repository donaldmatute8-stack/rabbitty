# Plan de pruebas físicas — push nativo iOS y cámara/QR

> Estado: **PENDIENTE / VERIFICADO FUNCIONALMENTE — no ejecutado en dispositivo físico.**
> Decisión de Marco (2026-12-25): el scanner/QR ya está validado desde admin y
> desde usuario Rabbitter; push nativo y cámara/QR físico quedan como pendientes
> documentados para cuando se retomen (no bloquean el avance actual).
> Fecha: 2026-12-25. Aplica a la app iOS nativa `com.rabbitty.app`
> (Capacitor + WKWebView). No requiere servicios pagos.

## 1. Qué ya está en el repo

- Bundle `com.rabbitty.app`; configuración Capacitor `serverUrl` por
  `CAPACITOR_SERVER_URL` (default `https://app.rabbitty.me`).
- `Info.plist` ya declara `NSCameraUsageDescription` y permisos de ubicación;
  `UIBackgroundModes` incluye location. Cámara/QR usa el escáner nativo con
  fallback web; en simulador no hay cámara trasera (por eso solo probamos
  fallback).
- Push:
  - `@capacitor/push-notifications` + `PlatformBridge.initPushNotifications` y
    `POST /api/notifications/push-token` (registra en `pushDevices`).
  - Envío por APNs `src/lib/push/apns.ts` usando `APNS_KEY_ID`, `APNS_TEAM_ID`,
    `APNS_BUNDLE_ID`, `APNS_PRIVATE_KEY`, `APNS_ENV` (`production` default o
    `sandbox`).
  - Diagnóstico `GET /api/notifications/push-check` y pantalla de ajustes;
    outbox/worker de notificaciones ya existen.
- En `.env.staging.local` actual **APNs y `PUSH_SEND_SECRET` están vacíos**
  (no se pudieron descifrar de Vercel); para probar push en staging hay que
  inyectar llaves de prueba/desarrollo.
- La app apunta hoy a `http://localhost:3100` para el simulador; un iPhone
  físico **no puede resolver `localhost` de la Mac**.

## 2. Requisitos para la prueba en dispositivo físico

### Hardware / cuentas
- 1 iPhone físico (iOS reciente) con cable USB (o TestFlight interno/Ad Hoc).
- Mac con Xcode actual y el proyecto `telegram-miniapp/ios/App`.
- Apple Developer Team/App ID con **Push Notifications** habilitado para
  `com.rabbitty.app` y provisioning profile de desarrollo/Ad Hoc que incluya la
  capability de push (regenerar perfiles si se agregó después).
- Una **APNs Auth Key (.p8)** con Key ID + Team ID (puede ser una key de
  desarrollo; no hace falta compartir la de producción si se crea una para
  staging; se carga como `APNS_PRIVATE_KEY`).
- Opcional (paridad): 1 Android físico con Google Play/FCM si se quiere probar
  Android; el foco inmediato es iOS.

### Backend accesible desde el dispositivo
- Opción A (recomendada, sin abrir túneles): desplegar un **staging compartible**
  (Vercel preview de `telegram-miniapp` + `rabbitty-admin` staging apuntando a
  la rama Neon `staging`), con HTTPS y APNs sandbox/prod según build.
- Opción B (local en misma Wi‑Fi): usar la IP LAN `http://192.168.100.85:3100`
  con `CAPACITOR_SERVER_URL` apuntando a esa IP; revisar ATS/cleartext y que
  `NEXT_PUBLIC_API_URL`/`NEXT_PUBLIC_ADMIN_API_URL` también sean alcanzables
  desde el teléfono (hoy apuntan a `localhost:3200`).
- Para push, el admin que envía debe tener las `APNS_*` configuradas
  (`APNS_ENV=sandbox` para builds debug/Xcode; `production` para TestFlight/App
  Store) y `PUSH_SEND_SECRET` si aplica al worker de push.
- Variables a inyectar en staging (sin imprimir valores):
  `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID=com.rabbitty.app`,
  `APNS_PRIVATE_KEY` (contenido `.p8`, escapes `\n`), `APNS_ENV`,
  `PUSH_SEND_SECRET` (si el worker lo pide).
- Cuentas de prueba: `appreview@rabbitty.me` (OTP `123456`) y negocio de prueba
  `Café Prueba`/`Restaurante Prueba` en rama `staging`.

### Build para dispositivo
1. `CAPACITOR_SERVER_URL=https://<staging-url> npx cap sync ios`
2. Abrir `ios/App/App.xcworkspace` en Xcode; elegir equipo/provisioning con push
   capability; instalar en iPhone por cable (o Archive → TestFlight interno).
3. Aceptar permiso de notificaciones y de cámara en el dispositivo.

## 3. Matriz de pruebas

### Push nativo
1. Primer arranque: permiso de notificaciones aparece con copy correcto; negar y
   ver que la app no crashea; luego conceder en Ajustes.
2. Al conceder: `POST /api/notifications/push-token` registra token en
   `pushDevices` (verificar en DB staging/endpoint `push-check`).
3. Push con app abierta (foreground): banner/lista/sonido visibles
   (`presentationOptions` ya configurado).
4. Push con app en background y con app cerrada (kill): llega y abre la app.
5. Deep links: push de recompensa/pedido/membresía abre la ruta correcta
   (`/profile/wallet`, `/track/...`, `/memberships`, etc.).
6. Recompensa real desde staging: pagar pedido en POS/API → notificación de
   Bunz llega al dispositivo; también notificación de pedido al dueño.
7. Reintentos/idempotencia: mismo evento no duplica push; token inválido/revocado
   se limpia sin romper el worker.
8. Diagnóstico en Ajustes → notificaciones muestra estado real (`push-check`).

### Cámara / QR físico
1. Abrir Escáner: permiso de cámara aparece; negar → fallback claro; conceder →
   vista de cámara real (no el mensaje “sin cámara trasera” del simulador).
2. Escanear **Rabbitty Code** de otro dispositivo/cuenta demo (QR real en pantalla
   o impreso): identifica al Rabbitter y abre flujo de dar/cobrar Bunz.
3. Escanear QR de mesa/negocio y QR de ticket/recompensa (claim): cada uno abre
   la pantalla correcta y verifica firma/negocio.
4. Linterna on/off (si el dispositivo lo soporta), zoom 1x/2x/3x, galería
   “Elegir una foto”, entrada manual de código de 6 dígitos.
5. Condiciones: poca luz, reflejo, QR pequeño/lejano, cámara obstruida, giro/
   background → mensajes claros sin crash.
6. Validar que no se cobra ni se emite nada hasta confirmar en pantalla; cancelar
   a mitad no deja estados huérfanos.
7. Repetir al menos un flujo completo en `Café Prueba`/`Restaurante Prueba` en
   staging (dar Bunz, cobrar Bunz, validar canje).

## 4. Qué necesito de ti para ejecutarlo

1. **Un iPhone físico** disponible (y idealmente Android si se quiere paridad).
2. Confirmar acceso a **Apple Developer** (Team ID, App ID `com.rabbitty.app`,
   provisioning con Push Notifications) y una **APNs Auth Key `.p8`** para
   staging (Key ID + Team ID; el contenido se carga directo en envs locales/staging,
   no en el repo).
3. Decidir cómo exponer staging al teléfono:
   - **(A)** URL HTTPS de staging compartible (Vercel preview + Railway staging), o
   - **(B)** usar IP LAN de tu Mac + configurar `NEXT_PUBLIC_*`/ATS para esa prueba.
4. Confirmar `APNS_ENV` según el build (sandbox para Xcode debug, production para
   TestFlight) y si se usa `PUSH_SEND_SECRET`.
5. Un segundo dispositivo/pantalla o QR impreso para escanear durante la prueba.

## 5. Criterios de salida

- Token de push registrado y 3 escenarios (foreground/background/killed) recibidos
  en iPhone físico.
- Escaneo QR real de Rabbitty Code + ticket/mesa/canje operativo sin crashes.
- Logs de admin/app sin errores 500/APNs 4xx durante la sesión.
- Documentar evidencia (capturas/fecha/device iOS/build) en `Docs/OPS`.

## 6. Riesgos / notas

- No probar push contra producción con cuentas reales; usar staging y cuentas
  demo. Si se usa una APNs key de producción para debug, el build debe ser
  `APNS_ENV=production` (TestFlight) o fallará el envío.
- La app iOS hoy apunta a `localhost` en simulador; no copiar ese build al
  teléfono sin cambiar `CAPACITOR_SERVER_URL` a una URL alcanzable.
- Mantener el escaneo y push detrás de feature flags si algo no queda validado
  antes de release.

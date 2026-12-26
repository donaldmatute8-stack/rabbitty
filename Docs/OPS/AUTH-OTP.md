# OTP del admin: nunca a un buzón con catch-all

## El problema (16 dic 2026)

Cuando un administrador de otro tenant pedía su código, el correo llegaba al
buzón del fundador con un código que parecía de prueba.

Causa: **`rabbitty.me` usa ImprovMX con catch-all**. Cualquier dirección
`algo@rabbitty.me` que no exista se reenvía a un único buzón. Varias cuentas de
administrador se crearon con correos internos (`bullbox@rabbitty.me`,
`tester@rabbitty.me`, `pos-reviewer@rabbitty.me`, `appreview@rabbitty.me`), así
que su OTP aterrizaba en el buzón del fundador.

Riesgo real: quien recibe ese código puede entrar como ese administrador. No es
solo ruido.

## La regla

Un correo `@rabbitty.me` **nunca** recibe OTP por email: no es un buzón del
usuario, es un alias del dominio.

| Canal | Comportamiento |
|---|---|
| Email `@rabbitty.me` | bloqueado (no se crea token, no se envía) |
| Email real | se envía normal |
| Teléfono / Telegram | se intenta; si nada funciona, error claro |
| Cuentas demo (`tester`, `pos-reviewer`, `appreview`) | código fijo, sin correo |

## Qué ve el administrador afectado

> "Esta cuenta usa un correo interno de Rabbitty (@rabbitty.me): el código
> llegaría a otra persona. Pide que registren tu correo real en Personal & Roles."

La corrección la hace el dueño de la plataforma desde el panel: **Personal &
Roles → correo real**. Mientras no se cambie, esa cuenta no puede entrar sola.

## Cuentas a corregir hoy

| Cuenta | Rol | Acción |
|---|---|---|
| `bullbox@rabbitty.me` | AFFILIATE | poner correo real del dueño de Bull Box |
| `tester@rabbitty.me` | demo | dejar (código fijo 123456) |
| `pos-reviewer@rabbitty.me` | demo | dejar |
| `appreview@rabbitty.me` | demo de consumidor | dejar |

## Archivos

- `apps/admin/src/app/api/auth/otp/send/route.ts` — bloqueo antes de crear token.
- `telegram-miniapp/src/app/api/auth/otp/send/route.ts` — mismo criterio, con
  cadena Telegram/SMS intacta y mensaje propio cuando no hay canal.

## Acceso Rabbitter y acceso de negocio (2026-12-26)

- **Copy real del canal:** `/onboarding` y `PhoneAuthFlow` muestran `data.message`
  de `POST /api/auth/otp/send` (incluye correo enmascarado, Telegram o SMS).
  Antes onboarding imprimía el teléfono aunque el código llegara al correo.
- **Telegram también con correo:** `otp/send` busca `telegramId` (y teléfono
  vinculado) por correo además de por teléfono. El canal `telegram` funciona con
  ambos; `auto` sigue siendo correo → Telegram vinculado → Gateway → SMS.
- **Selector de canal:** en `/onboarding`, `/login` y `/business/login`:
  Automático/Telegram para correo; Automático/Telegram/SMS para teléfono
  (SMS México deshabilitado mientras falte TextBee).
- **WhatsApp:** el canal queda listo en código y se activa solo cuando existen
  `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` y
  `WHATSAPP_OTP_TEMPLATE_NAME` (plantilla AUTHENTICATION aprobada por Meta).
  Mientras falten, `/api/auth/otp/config` devuelve `whatsapp:false`, la UI no
  muestra la opción y `auto` no intenta WhatsApp. Ver `WHATSAPP-BUNZY.md`.
- **Acceso de negocio (`/business/login`):** web/TMA usan OTP por correo o
  teléfono + Telegram opcional + fast-login Face ID/PIN. `otp/verify` con
  `context: 'business'` no crea cuentas nuevas y exige rol `AFFILIATE`/`ADMIN`
  o un negocio propio. En app nativa `/business*` sigue bloqueado y redirige a
  `/` (App Store 2.1/3.1.1).

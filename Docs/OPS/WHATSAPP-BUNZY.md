# Bunzy en WhatsApp + OTP de login por WhatsApp

**Estado:** `IMPLEMENTED — NOT WIRED` (código listo, faltan IDs/permisos de Meta y el número de SignalWire).
No hay migración de base de datos.

## Qué hace el código

| Pieza | Archivo | Función |
|---|---|---|
| Cliente Cloud API | `telegram-miniapp/src/lib/whatsapp.ts` | Envía texto/plantilla OTP, valida `X-Hub-Signature-256` y verify token. |
| Webhook entrante | `telegram-miniapp/src/app/api/whatsapp/webhook/route.ts` | GET handshake + POST firmado. Resuelve `from` contra `users.phoneNumber` (últimos 10 dígitos), guarda el mensaje en el hilo `bot` y responde con `generateBunzyReply` (mismo historial que la app). |
| OTP login | `telegram-miniapp/src/app/api/auth/otp/send/route.ts` + `otp/config/route.ts` | Canal `whatsapp` y opción visible solo si está configurado. En `auto`, teléfono intenta WhatsApp primero y cae a correo/Telegram/SMS si falla. |
| Voz SignalWire | `telegram-miniapp/src/lib/signalwireVoice.ts` + `app/api/whatsapp/signalwire/voice/` | Contesta la llamada de verificación de Meta con `<Gather input="speech dtmf">`, extrae el código de 6 dígitos, verifica contra `verify_code` si hay token y avisa a los admins por Telegram. |

Seguridad/identidad:
- Meta firma el cuerpo crudo; sin `WHATSAPP_APP_SECRET` el webhook responde 503.
- SignalWire valida `SIGNALWIRE_SIGNING_KEY` (SHA-256 o fallback SHA-1) o, si no está, `?secret=WHATSAPP_VOICE_WEBHOOK_SECRET`.
- No crea cuentas desde WhatsApp. Si el número no está en `users.phoneNumber`, Bunzy pide registrarse/iniciar sesión con ese mismo número.
- Las respuestas de Bunzy no ejecutan transferencias ni pagos: si propone una operación, el mensaje remite a confirmarla en la app.
- La ventana de servicio de WhatsApp (24 h desde el último mensaje del usuario) permite texto libre. El OTP fuera de esa ventana usa plantilla `AUTHENTICATION` aprobada por Meta.

## Variables de entorno (Vercel producción)

| Variable | Obligatoria | Notas |
|---|---|---|
| `WHATSAPP_ACCESS_TOKEN` | Sí | System user token con `whatsapp_business_messaging` (+ `whatsapp_business_management` para verificar/registrar el número). |
| `WHATSAPP_PHONE_NUMBER_ID` | Sí | ID del número SignalWire dentro de la WABA. |
| `WHATSAPP_APP_SECRET` | Sí | App Secret de Meta; valida la firma del webhook. |
| `WHATSAPP_VERIFY_TOKEN` | Sí | Cadena que tú inventas y pegas igual en Meta → Webhooks. |
| `WHATSAPP_API_VERSION` | No | Default `v23.0`; se puede subir sin tocar código. |
| `WHATSAPP_OTP_TEMPLATE_NAME` | Sí para OTP | Nombre de la plantilla AUTHENTICATION aprobada (ej. `rabbitty_otp`). |
| `WHATSAPP_OTP_TEMPLATE_LANG` | No | Default `es_MX` (debe coincidir con la plantilla). |
| `WHATSAPP_OTP_TEMPLATE_BUTTON` | No | `0` solo si la plantilla no trae botón copy_code. |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | No | Solo para crear/consultar plantillas por API. |
| `SIGNALWIRE_SIGNING_KEY` | Recomendada | API Credentials → Signing Key de SignalWire. |
| `WHATSAPP_VOICE_WEBHOOK_SECRET` | Alternativa | Si no usas Signing Key, ponla en la URL como `?secret=...`. |
| `WHATSAPP_VERIFY_CALL_LANGUAGE` | No | Default `en-US` (`<Gather>`); si pides la llamada en español usa `es-MX`. |
| `WHATSAPP_ADMIN_TELEGRAM_IDS` | No | Override de `ADMIN_TELEGRAM_IDS` para recibir el código de verificación por Telegram. |

## Montaje en Meta / SignalWire (lo que falta)

1. **SignalWire:** número dedicado para Bunzy. En el número → Voice → *When a call comes in* → **LaML Webhooks** → `https://app.rabbitty.me/api/whatsapp/signalwire/voice` (o agrega `?secret=...` si no configuras `SIGNALWIRE_SIGNING_KEY`).
2. **Meta App:** crea la app, agrega el producto WhatsApp, vincula la WABA y agrega el número de SignalWire.
3. **Verificación del número por llamada (VOICE):**
   ```bash
   curl -X POST "https://graph.facebook.com/v23.0/$WHATSAPP_PHONE_NUMBER_ID/request_code?code_method=VOICE&language=es_MX" \
     -H "Authorization: Bearer $WHATSAPP_ACCESS_TOKEN"
   ```
   Meta llama al número; el webhook de voz responde y escucha "Verification code is <código>" (3 veces). El código llega a los admins por Telegram y, si `WHATSAPP_ACCESS_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID` están puestos, se llama automáticamente a `/verify_code`. Si no, ingrésalo manualmente:
   ```bash
   curl -X POST "https://graph.facebook.com/v23.0/$WHATSAPP_PHONE_NUMBER_ID/verify_code?code=123456" \
     -H "Authorization: Bearer $WHATSAPP_ACCESS_TOKEN"
   ```
4. **Registrar el número** con un PIN de 6 dígitos (2FA de la cuenta):
   ```bash
   curl -X POST "https://graph.facebook.com/v23.0/$WHATSAPP_PHONE_NUMBER_ID/register" \
     -H "Authorization: Bearer $WHATSAPP_ACCESS_TOKEN" -H "Content-Type: application/json" \
     -d '{"messaging_product":"whatsapp","pin":"<PIN_6_DIGITOS>"}'
   ```
5. **Plantilla OTP** categoría `AUTHENTICATION` con botón `COPY_CODE` (el código va en body y botón):
   ```bash
   curl -X POST "https://graph.facebook.com/v23.0/$WHATSAPP_BUSINESS_ACCOUNT_ID/message_templates" \
     -H "Authorization: Bearer $WHATSAPP_ACCESS_TOKEN" -H "Content-Type: application/json" \
     -d '{
       "name":"rabbitty_otp","language":"es_MX","category":"AUTHENTICATION",
       "message_send_ttl_seconds":600,
       "components":[
         {"type":"body","add_security_recommendation":true},
         {"type":"footer","code_expiration_minutes":10},
         {"type":"buttons","buttons":[{"type":"otp","otp_type":"copy_code","text":"Copiar código"}]}
       ]
     }'
   ```
6. **Webhook de mensajes:** en Meta → WhatsApp → Configuration:
   - Callback URL: `https://app.rabbitty.me/api/whatsapp/webhook`
   - Verify token: el mismo `WHATSAPP_VERIFY_TOKEN`
   - Suscríbete al campo `messages`.
7. **Vercel producción:** agrega las variables de la tabla y redeploy de la app (`scripts/deploy-app.sh`).

## Pruebas de aceptación

- `GET https://app.rabbitty.me/api/auth/otp/config` → `"whatsapp":true` cuando esté configurado.
- En `/login`, `/business/login` y `/onboarding`, al escribir un teléfono aparece la opción **WhatsApp** y en `auto` se envía primero por ahí.
- Un usuario existente escribe al WhatsApp de Bunzy → recibe respuesta y el hilo aparece en el chat de Bunzy dentro de la app.
- Un número sin cuenta recibe el aviso de registrarse; no se crea usuario.
- OTP por WhatsApp llega como plantilla y el código verifica en `/api/auth/otp/verify` (mismo flujo de siempre).

> Nota: WhatsApp Cloud API tiene su esquema de precios por conversación/plantilla de Meta; no asumir costo cero. Este canal evita el costo por SMS directo y el enrutamiento por carrier, pero la tarifa vigente de Meta debe revisarse antes de escalar.

## Plantillas, embudos y canales (actualizado)

Ver `Docs/OPS/WHATSAPP-TEMPLATES-Y-FUNNELES.md` para catálogo de plantillas fuera de 24 h,
embudos landing/WhatsApp y SEO/GEO/AEO; y `Docs/OPS/BUNZY-OMNICANAL.md` para la fuente
única de Bunzy por canal.

## Variables ya configuradas en Vercel (2026-12-26)

- `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_VOICE_WEBHOOK_SECRET`, `WHATSAPP_API_VERSION=v23.0`,
  `WHATSAPP_OTP_TEMPLATE_NAME=rabbitty_otp`, `WHATSAPP_OTP_TEMPLATE_LANG=es_MX` y
  `WHATSAPP_OTP_TEMPLATE_BUTTON=1` quedaron creadas en producción y preview.
- El valor de los tokens generados y la URL de voz con `?secret=` están en
  `~/.local/share/rabbitty-backups/whatsapp-env.txt` (modo 600, no commitear).
- Faltan las credenciales de Meta: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
  `WHATSAPP_BUSINESS_ACCOUNT_ID` y `WHATSAPP_APP_SECRET`. Hasta entonces
  `/api/auth/otp/config` sigue devolviendo `whatsapp:false`.

## URLs legales para Meta (2026-12-26)

- **Privacy Policy URL:** https://www.rabbitty.me/privacy
- **Terms of Service URL:** https://www.rabbitty.me/privacy#terminos (limpia tras deploy: https://www.rabbitty.me/terms)
- **User Data Deletion URL:** https://www.rabbitty.me/data-deletion (página nueva dedicada; requiere deploy de landing. Interim live: https://www.rabbitty.me/privacy#privacidad)

La página `/data-deletion` explica la baja desde la app (Perfil → Configuración → Eliminar cuenta permanentemente), solicitud por correo a privacidad@rabbitty.me (LFPDPPP, 20 días hábiles), datos de WhatsApp/Bunzy, y qué se elimina vs conserva por obligación legal.

## Credenciales Meta cargadas desde `.env`

- `WHATSAPP_APP_SECRET` creado en Vercel (app) desde `APP_SECRET`.
- `NEXT_PUBLIC_WHATSAPP_NUMBER` creado en Vercel (landing) desde `BUNZY_NUMBER`.
- Siguen pendientes en Vercel: `WHATSAPP_ACCESS_TOKEN` (System User), `WHATSAPP_PHONE_NUMBER_ID` y `WHATSAPP_BUSINESS_ACCOUNT_ID`.
- `BUNZY_NUMBER_ID` del `.env` es un UUID de SignalWire (no es el Phone Number ID de Meta).

## Estado desplegado (2026-12-26 noche)

App `app.rabbitty.me` y landing `www.rabbitty.me` ya sirven los endpoints nuevos:
- `https://www.rabbitty.me/privacy` (Privacy)
- `https://www.rabbitty.me/terms` → `/privacy#terminos` (Terms)
- `https://www.rabbitty.me/data-deletion` (User Data Deletion)
- Webhook Meta: `https://app.rabbitty.me/api/whatsapp/webhook`
- Voz SignalWire: URL con `?secret=` en `whatsapp-env.txt` (o sin secreto si se agrega `SIGNALWIRE_SIGNING_KEY`).
- Webhook Meta verificado 200 con el verify token; voz respondió 200 con `<Gather>` y 403 sin secreto.
- `whatsapp:false` en `/api/auth/otp/config` hasta agregar `WHATSAPP_ACCESS_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID`.

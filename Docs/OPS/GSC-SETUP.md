# Conectar Google Search Console (solo lectura) al informe semanal

El informe de los lunes (Admin `ops-reports`) consulta Search Console si existen estas variables en **Railway → `rabbitty-admin` → production**:

| Variable | Obligatoria | Valor |
|---|---|---|
| `GSC_SERVICE_ACCOUNT_JSON_BASE64` | Sí | JSON de service account codificado en base64 (una línea) |
| `GSC_SITE_URL` | No | `sc-domain:rabbitty.me` (o `https://www.rabbitty.me/`); si falta se auto-detecta la propiedad accesible |

## Pasos para crear la credencial

1. Google Cloud Console → crear/elegir proyecto (ej. `rabbitty-seo`).
2. **APIs & Services → Library** → habilitar **Google Search Console API**.
3. **IAM & Admin → Service Accounts** → crear cuenta `rabbitty-gsc-reader` (sin roles de proyecto).
4. En la cuenta → **Keys → Add key → Create new key → JSON**. Descargar el archivo (no commitearlo).
5. Copiar el `client_email` de la service account (termina en `iam.gserviceaccount.com`).
6. En **Search Console** → propiedad `rabbitty.me` (dominio o prefijo URL) → **Configuración → Usuarios y permisos → Agregar usuario**:
   - pegar el `client_email`
   - permiso **Restringido** (lectura) — suficiente para Search Analytics; si no aparece la propiedad, verificar que la propiedad sea de la misma cuenta.
7. Codificar el JSON en base64 y cargarlo en Railway:
   ```bash
   base64 -i ruta/al/key.json | tr -d '\n'
   ```
   Pegar el resultado en `GSC_SERVICE_ACCOUNT_JSON_BASE64` (y opcional `GSC_SITE_URL=sc-domain:rabbitty.me`).
8. Probar sin esperar al lunes:
   ```bash
   curl -s -H "Authorization: Bearer $CRON_SECRET" https://admin.rabbitty.me/api/ops/gsc
   ```
   Debe responder `ok:true` con `current`, `previous` y `topQueries`.

Mientras no existan las variables, el informe semanal muestra `GSC: NOT_CONFIGURED` y el endpoint responde 503.

## Workaround si Search Console dice “email not found” al agregar la service account

Es un bug conocido de Google con service accounts nuevas (2026). La service account sí funciona por API (token válido), pero Search Console UI rechaza el correo. Workaround: hacer que la service account sea owner verificada vía **Site Verification API + DNS TXT**.

1. En Google Cloud Console del proyecto `rabbitty-business` habilitar **Site Verification API**:
   `https://console.developers.google.com/apis/api/siteverification.googleapis.com/overview?project=547460332117`
2. Avisar a Marco/desarrollador para generar el token TXT:
   con las credenciales de la service account se llama `POST https://www.googleapis.com/siteVerification/v1/token`
   con `{ site: { type: "INET_DOMAIN", identifier: "rabbitty.me" }, verificationMethod: "DNS_TXT" }`.
3. Agregar en el DNS de `rabbitty.me` un registro **TXT** con el valor `google-site-verification=...` devuelto (mismo DNS donde ya está verificada la propiedad de dominio; no borrar los TXT existentes).
4. Llamar como service account:
   - `POST https://www.googleapis.com/siteVerification/v1/webResource?verificationMethod=DNS_TXT`
     con `{ site: { type: "INET_DOMAIN", identifier: "rabbitty.me" } }`
   - `POST https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Arabbitty.me`
     (scope `webmasters` completo; registra la propiedad en la cuenta de la SA).
5. Cargar credenciales en Railway `rabbitty-admin` production:
   - `GSC_SERVICE_ACCOUNT_JSON_BASE64` = base64 del JSON (sin saltos)
   - `GSC_SITE_URL=sc-domain:rabbitty.me`
6. Probar:
   ```bash
   curl -s -H "Authorization: Bearer $CRON_SECRET" https://admin.rabbitty.me/api/ops/gsc
   ```
   y debe devolver `ok:true`.

Alternativa si no se quiere tocar DNS: usar OAuth de la cuenta Google dueña de la propiedad (crear OAuth client + refresh token con scope `webmasters.readonly`) y guardar las credenciales en Railway; el código de `gsc-report.ts` se adapta para leer refresh token.

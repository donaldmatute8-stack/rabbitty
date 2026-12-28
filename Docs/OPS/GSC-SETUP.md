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

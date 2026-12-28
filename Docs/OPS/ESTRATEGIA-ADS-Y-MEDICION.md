# Estrategia de Ads pagados y medición del embudo (2026-12-28)

> Sin redes sociales orgánicas. Todo lo pagado se mide con UTM/gclid + eventos first-party + GSC/GA4/Ads.

## 1. Principio: primero medición, luego pauta

Antes de prender campañas hay que tener:
1. **GA4 + Google Ads conversion tracking** (o GTM) en `www.rabbitty.me`.
2. **Conversiones backend** que ya existen o quedaron cableadas:
   - clics a WhatsApp: `/wa` y `/bunzy` → `qr_telemetry_events` (`wa:*`).
   - solicitud de negocio: `/api/apply` → `ownedBusinesses` + evento `funnel:apply:*`.
   - bono de bienvenida consumidor: `/api/welcome-claim` → `pendingVaults` + `funnel:welcome:*`.
   - nicho no cubierto: `/api/niches/request` → `niche_requests`.
   - órdenes/revenue: `orders` (restaurant DB).
   - OTP/login: `users`/`webSessions` (por canal cuando se instrumente).
3. **GSC** conectado al informe de lunes (`Docs/OPS/GSC-SETUP.md`).

## 2. Variables de medición en Vercel (proyecto landing `rabbitty`)

Opcionales; si no existen, la landing funciona igual y no carga scripts:

| Variable | Ejemplo | Uso |
|---|---|---|
| `NEXT_PUBLIC_GTM_ID` | `GTM-XXXXXX` | Contenedor GTM (recomendado si usan GTM) |
| `NEXT_PUBLIC_GA4_ID` | `G-XXXXXXXXXX` | gtag directo a GA4 |
| `NEXT_PUBLIC_GOOGLE_ADS_ID` | `AW-XXXXXXXXX` | gtag de Google Ads |
| `NEXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL` | `AW-.../abcDEF` (solo label) | conversión `Lead` (inicio de formulario / CTA) |
| `NEXT_PUBLIC_GOOGLE_ADS_APPLY_LABEL` | `.../xyzUVW` (solo label) | conversión `SubmitApplication` (solicitud enviada) |

- Si hay `GTM_ID`, se carga GTM y no se duplica gtag (configurar GA4/Ads dentro de GTM).
- Si no hay GTM, el layout carga gtag con `GA4_ID` y `ADS_ID`.
- `fireConversion` en `landing-page/src/app/page.tsx` empuja a `dataLayer`, `gtag('event', ...)` y, si hay labels de Ads, `gtag('event','conversion',{send_to})`.
- `AttributionCapture` guarda `utm_*`, `gclid` y `referrer` en `sessionStorage`; los formularios ya los envían a `/api/apply`.

## 3. Embudo y eventos

```
Anuncio (Google Ads) → UTM/gclid
  → Landing / /negocios / /download
      ├─ clic WhatsApp /wa o /bunzy  → qr_telemetry_events (wa:* / wa:bunzy_profile:*)
      ├─ /api/apply (B2B)           → ownedBusinesses + funnel:apply:*
      ├─ /api/welcome-claim (B2C)   → pendingVaults + funnel:welcome:*
      └─ /api/niches/request        → niche_requests
  → Aprobación/negocio activo → órdenes en `orders`
  → GSC (orgánico) e informe semanal de los lunes
```

### Convención de UTM
- `utm_source=google` (o `whatsapp`, `email`, `bunzy_profile`)
- `utm_medium=cpc` (ads), `profile`, `lead`, `email`
- `utm_campaign=alta_negocios_mx`, `app_recompensas_cdmx`, `marca_rabbitty`
- `utm_content=search_brand`, `search_b2b_pos`, `display_retargeting`
- `gclid` se guarda y se envía en el payload de `/api/apply` (`normalized.utm.gclid`).

### Consultas de medición (ejemplos)
```sql
-- Clics/eventos de la semana por campaña/evento
select campaign_ref, count(*) from qr_telemetry_events
where created_at >= now() - interval '7 days'
group by 1 order by 2 desc;

-- Solicitudes por UTM (guardadas en verificationData JSON de ownedBusinesses)
-- y métricas semanales: ver /api/ops/status y el informe de ops-reports.
```

## 4. Estrategia Ads pagados (para ejecutar después)

### Google Search Ads (prioridad 1 — intención alta)
Dos campañas separadas, presupuesto y landing distintos:
- **B2B afiliados → `/negocios`**
  - keywords: “software punto de venta restaurante”, “sistema POS para restaurantes México”, “programa de lealtad cafetería”, “sistema de recompensas restaurante”, “puntos de lealtad restaurante”.
  - negativas: “gratis”, “descargar crack”, “empleo”, “curso”.
- **B2C Rabbitters → `/download` o landing**
  - keywords locales: “app de recompensas restaurantes [ciudad]”, “cashback cafeterías [ciudad]”, “app para ganar recompensas México”.
  - negativas: “dinero real”, “retiros”, “cripto”.

### Google Display / Demand Gen / YouTube (prioridad 2)
- Retargeting de visitantes de `/negocios` y `/download` que no convirtieron.
- Audiencias similares a leads/afiliados aprobados.
- Sin perfiles orgánicos en redes.

### Presupuesto y decisión
- Piloto controlado de 2–4 semanas; separar presupuesto B2B/B2C.
- KPIs: costo por lead calificado, costo por afiliado aprobado/activado, CAC de Rabbitter activado, ROAS de recompra.
- Criterio de corte: pausar keywords/campañas con gasto sin conversión tras ventana definida; escalar solo las que superen umbral de calidad (decidir umbral con datos de la primera semana).
- Revisión cada lunes en el informe de Ops + GSC/GA4/Ads.

## 5. Qué falta para activar pauta
- IDs de GA4 / Google Ads (y labels de conversión) o contenedor GTM.
- Cuenta de Google Ads con método de pago y conversiones configuradas.
- GSC verificado con service account (workaround Site Verification API/DNS TXT; ver `GSC-SETUP.md`).
- Validar en producción que `dataLayer`/`gtag` y eventos `Lead`/`SubmitApplication` aparezcan en GA4/Ads antes de invertir.

## 6. Gate de Ads pagados (decisión automática cuando haya densidad)

La pauta queda **en espera** hasta que la red tenga usuarios y afiliados suficientes. El gate se evalúa con datos reales (excluye cuentas/negocios `sandbox` y pedidos `isTest`):

| Criterio | Variable en `rabbitty-admin` | Default |
|---|---|---|
| Afiliados activos (`APPROVED`/`ACTIVE`/`VERIFIED`, no sandbox) | `ADS_GATE_MIN_AFFILIATES` | 15 |
| Rabbititters activos últimos 30 días (no sandbox) | `ADS_GATE_MIN_ACTIVE_USERS` | 250 |
| Pedidos últimos 30 días (no test, no `billOnly`, no cancelados) | `ADS_GATE_MIN_ORDERS_30D` | 100 |

- **Informe semanal (lunes):** incluye línea `Gate Ads pagados: LISTO / EN ESPERA` con avance `actual/meta` y, si está listo, una decisión sugerida.
- **Aviso automático:** el planificador revisa el gate a las 09:00 MX; la primera vez que se cumple (y como máximo una vez cada 30 días, dedupe `auditEntries` `ADS_READINESS_MET`) envía Telegram + correo al fundador. **No activa pauta ni gasta**; solo avisa para decidir.
- **Consulta manual:** `GET https://admin.rabbitty.me/api/ops/ads-readiness` con `Authorization: Bearer $CRON_SECRET` → `ready`, `criteria`, `missing`, `summary`.
- Ajustar umbrales = cambiar variables en Railway `rabbitty-admin` (sin redeploy inmediato si se reinicia el servicio).
- Si el gate está listo: cargar `NEXT_PUBLIC_GTM_ID`/`NEXT_PUBLIC_GA4_ID`/`NEXT_PUBLIC_GOOGLE_ADS_ID` + labels en Vercel landing, validar conversiones y ejecutar piloto de Google Search por 2–4 semanas.

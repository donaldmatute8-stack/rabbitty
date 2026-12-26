# Handoff — Vigía 24/7 de Rabbitty (documento exportable)

> **Para quién:** agente/servicio de monitoreo externo (“vigía”) que revisa Rabbitty
> cada N minutos. **Sin servicios pagos** (no Sentry/APM). Solo lectura.
> **Fecha:** 2026-12-25. Versión 1.
>
> Este documento es autocontenido: se puede entregar tal cual al vigía junto con
> `scripts/vigia-check.mjs` y las 3 variables indicadas abajo.

---

## 1. Qué debe vigilar

1. **App consumidor** (`https://app.rabbitty.me`) viva: `GET /api/health` → 200.
2. **Admin / API** (`https://admin.rabbitty.me`) viva y con bases de datos OK:
   `GET /api/health?strict=1` → 200 con `status: "ok"`.
3. **Invariantes operativos** (read-only) en admin:
   `GET https://admin.rabbitty.me/api/internal/ops-status` con header
   `x-ops-token: <OPS_READONLY_TOKEN>` → 200 y `status` distinto de `critical`.
   Este endpoint reutiliza los mismos invariantes que el scheduler interno
   (`ops-health`): bases, backups, caja/cobros, outbox de notificaciones, ledger,
   tienda, 2FA, Telegram, etc. No envía alertas ni modifica datos.

El script `scripts/vigia-check.mjs` hace exactamente las 3 comprobaciones y
devuelve un JSON por stdout con exit code:
- `exit 0`: todo ok o solo warnings (sin críticos).
- `exit 1`: algún health falló o hay al menos un invariante `critical`.

---

## 2. Variables y credenciales que SÍ se le dan

| Variable | Valor | Obligatoria |
|---|---|---|
| `VIGIA_APP_URL` | `https://app.rabbitty.me` | Sí |
| `VIGIA_ADMIN_URL` | `https://admin.rabbitty.me` | Sí |
| `VIGIA_OPS_TOKEN` | valor de `OPS_READONLY_TOKEN` (solo lectura, dedicado) | Sí (si falta, el script solo revisa healthchecks públicos) |
| `VIGIA_TIMEOUT_MS` | timeout por petición en ms, default `15000` | No |

### Cómo obtener `OPS_READONLY_TOKEN` (Marco, una vez al deploy)
1. Generar un token aleatorio largo (p. ej. `openssl rand -hex 24`, prefijo `ops_ro_`).
2. En **Railway → servicio `rabbitty-admin` → Variables**, agregar
   `OPS_READONLY_TOKEN=<token>` (no reutilizar `CRON_SECRET`).
3. Redeploy/restart del admin; verificar:
   ```bash
   curl -s -H "x-ops-token: $OPS_READONLY_TOKEN" \
     https://admin.rabbitty.me/api/internal/ops-status | head -c 300
   ```
   Debe responder 200 con `"readonly": true`.
4. Entregar el token por canal privado al vigía (no commitearlo al repo).

> **Estado actual (2026-12-26):** ACTIVADO EN PRODUCCIÓN. `OPS_READONLY_TOKEN` quedó
> configurado en Railway `rabbitty-admin` production y el token se guardó localmente
> en `~/.local/share/rabbitty-backups/ops-readonly-token.txt` (permisos 600, no
> commitear). Verificado: `GET /api/internal/ops-status` con header → 200
> `readonly:true` (`status:warn`, 0 críticos); sin header → 401. Primera corrida de
> `scripts/vigia-check.mjs` → `exit 0` (0 críticos, 2 warnings conocidos). Entregar el
> token al vigía por canal privado.

### Accesos opcionales (solo lectura, si se quieren dar)
| Acceso | Para qué | Condición |
|---|---|---|
| GitHub fine-grained PAT **solo lectura** de Actions/Contents | Ver si los workflows/crons (`Ops Health Invariants`, `Database Backups`, `CI`) están verdes | Solo read; nunca secrets de Actions |
| Vercel token **read-only** | Ver deployments/estado de la app | No dar token de escritura/deploy |
| Railway token **read-only** (viewer) | Ver deployments/logs del admin | No dar token de escritura/deploy |
| Acceso al chat de Telegram del bot ops (`@RabbittyOps_Bot`) | Recibir alertas que ya manda el admin | No compartir el token del bot |

---

## 3. Qué NO se le da (prohibido)

- `CORE_DATABASE_URL`, `RESTAURANT_DATABASE_URL`, `MIGRATE_*`, cadenas de conexión
  a Neon/Postgres (ni de staging ni de producción).
- `CRON_SECRET` (puede disparar crons/acciones), `RABBITTY_API_SECRET`,
  `RATING_INTERNAL_SECRET`, `AUTH_SECRET`, `PUSH_SEND_SECRET`.
- Secretos live de Stripe (`sk_live_*`, `whsec_*`), llaves de Apple/APNs (`.p8`,
  Key ID, Team ID), tokens de Vercel/Railway/GitHub de escritura.
- Cualquier variable de negocio o dato personal de usuarios/comercios.

Si el vigía detecta algo raro, **no investiga dentro de la DB**: escala a Marco
con el JSON del check y la hora; la investigación se hace con el runbook interno.
Nunca pegar tokens en reportes/tickets.

---

## 4. Cómo ejecutarlo

Requisitos: Node.js 20+ (sin dependencias). Tener `scripts/vigia-check.mjs` del
repo (o copia del archivo).

```bash
VIGIA_APP_URL=https://app.rabbitty.me \
VIGIA_ADMIN_URL=https://admin.rabbitty.me \
VIGIA_OPS_TOKEN="<OPS_READONLY_TOKEN>" \
node scripts/vigia-check.mjs
```

Salida ejemplo (JSON):
```json
{
  "checkedAt": "2026-12-25T22:12:47.662Z",
  "services": {
    "app":   { "ok": true, "status": 200, "ms": 120, "health": "ok", "error": null },
    "admin": { "ok": true, "status": 200, "ms": 81, "health": "ok", "checks": { "restaurant": {"ok": true}, "core": {"ok": true} }, "error": null },
    "invariants": {
      "ok": true, "status": 200, "global": "warn", "ms": 1848,
      "counts": { "total": 20, "critical": 0, "warn": 6, "ok": 14 },
      "critical": [], "warn": [{ "metric": "...", "detail": "..." }], "error": null
    }
  },
  "ok": true,
  "issues": []
}
```

### Frecuencia recomendada
- Cada **5 minutos** (o 1–5 min) con cron/launchd/agente gratuito.
- Ejemplo cron:
  ```cron
  */5 * * * * cd /ruta/al/repo && VIGIA_APP_URL=... VIGIA_ADMIN_URL=... VIGIA_OPS_TOKEN=... node scripts/vigia-check.mjs >> /var/log/rabbitty-vigia.log 2>&1
  ```
- El endpoint de invariantes consulta las 2 bases; no correrlo más de cada minuto
  para no cargar Neon innecesariamente. El scheduler interno del admin ya corre
  cada 15 min y alerta por su cuenta a Telegram/email; el vigía es una capa
  externa independiente.

---

## 5. Qué hacer según el resultado

| Resultado | Acción del vigía |
|---|---|
| `exit 0`, `services.*.ok=true` | Todo bien; guardar/rotationar log. |
| `app.ok=false` o `admin.ok=false` | Reportar a Marco de inmediato con `status`, `ms`, `error` y hora. Reintentar 1 vez en 30 s antes de escalar. |
| `invariants.critical` no vacío | Reportar a Marco con la lista `critical` (métrica + detalle) y `checkedAt`. Es la señal más importante. |
| `invariants.warn` | Reportar resumen diario (no despertar a nadie de madrugada salvo que aumente). |
| Script no corre / timeout repetido | Avisar a Marco; probablemente problema de red del vigía o caída total. |

No ejecutar acciones correctivas (reinicios, deploys, cambios de datos): el vigía
solo observa y escala.

---

## 6. Checklist de activación (al autorizar el deploy)

- [x] `OPS_READONLY_TOKEN` creado y configurado en Railway `rabbitty-admin` (2026-12-26).
- [x] `GET /api/internal/ops-status` responde 200 con el header correcto (y 401 sin él).
- [ ] `scripts/vigia-check.mjs` entregado al vigía junto con este documento.
- [ ] `VIGIA_APP_URL`, `VIGIA_ADMIN_URL`, `VIGIA_OPS_TOKEN` cargados en el vigía.
- [x] Primera corrida manual del vigía revisada (0 críticos; 2 warnings conocidos).
- [ ] Canal de escalamiento a Marco confirmado.
- [ ] Verificado que el vigía NO tiene credenciales DB, `CRON_SECRET`, Stripe live, APNs ni tokens de escritura.

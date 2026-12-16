# Monitoreo y acciones — Rabbitty Ops

> Motor existente: `apps/admin/src/lib/ops-health.ts` (invariantes), `ops-scheduler.ts`
> (cada 15 min en horario, 60 de noche) y `ops-actions.ts` (acciones permitidas).
> Canal principal: **Telegram del fundador**; respaldo: correo (Resend).

## 1. Cómo llega el aviso

- **Telegram**: `TELEGRAM_BOT_TOKEN` + `GOD_TELEGRAM_CHAT_ID` (hoy `798431743`).
- **Correo**: `RESEND_API_KEY` + `OPS_ALERT_EMAIL`.
- Dedupe: solo cuando cambia el estado o cada 6 h si sigue roto.
- Cada mensaje trae el `metric`, el detalle y una pista de qué hacer.

**Estado del canal hoy:** bot dedicado `@RabbittyOps_Bot`
(`RABBITTYOPS_TELEGRAM_BOT_TOKEN`). El de soporte (`@Rabbittyme_bot`) queda solo
para usuarios. Los avisos van al chat del fundador (`GOD_TELEGRAM_CHAT_ID`).

Requisito: abrir el bot y presionar **Start** una vez. Sin eso, Telegram responde
`chat not found` y no hay forma de escribir al chat.

## 2. Catálogo de invariantes

| Métrica | Qué mide | Warn | Critical | Acción automática |
|---|---|---|---|---|
| `db_restaurant` / `db_core` | Alcanzabilidad y latencia | > 500 ms | sin conexión | — |
| `db_size_mb` | Tamaño de la base | > 300 MB | > 450 MB | — |
| `db_connections` | Conexiones abiertas | > 70 | > 95 | — |
| `ledger_gap_7d` | Órdenes con Bunz sin asiento | > 0 | — | — |
| `sessions_old` | Sesiones expiradas sin borrar | > 0 | — | **cleanup_sessions** |
| `notifications_backlog` | Outbox atascado | > 500 o > 120 min | — | **drain_outbox** |
| `backup_age_hours` | Frescura del respaldo S3 | > 8 h | > 12 h | respaldo en el scheduler |
| `admin_2fa` | Gate de 2FA para admins de tenant | no existe | — | — |
| `telegram_bot` | Token del bot vivo | revocado | — | — |
| `admin_totp_missing` | Admins sin TOTP | > 0 | — | — |
| `admin_new_ips_24h` | IPs nuevas en sesiones de admin | > 2 | — | — |
| `app_health` | App de Vercel responde | > 2 s | caída/degradada | — |
| `maintenance_age_hours` | Último mantenimiento | > 26 h | > 50 h | — |
| `neon_config` | Scale-to-zero y tope de CU | suspend ≠ 300 s o CU > 2 | — | **neon_guard** |
| `sales_recent` | **Informativo**: cobros del tenant | — | — | — |
| `stale_cash_shifts` | **Informativo**: turno abierto | — | — | — |
| `tienda_agotados` | Publicados sin existencias | parcial | todo | — |
| `app_cliente_config` | Config de la app | — | rota | — |

## 3. Acciones permitidas

| Acción | Dispara con | Qué hace | Cooldown | Tope/día |
|---|---|---|---|---|
| `cleanup_sessions` | `sessions_old` ≠ ok | Borra `webSessions` vencidas > 7 d | 6 h | 4 |
| `drain_outbox` | `notifications_backlog` ≠ ok | Llama al worker de notificaciones | 10 min | 50 |
| `neon_guard` | `neon_config` ≠ ok | Pone suspend=300 s y CU máximo 1 si hay deriva | 6 h | 4 |

Reglas:

- Solo estas dos. **No** se reinician servicios, no se tocan pagos, no se borran
  datos de negocio.
- El cooldown vive en memoria del proceso: se reinicia al desplegar.
- Si quieres una acción nueva: se agrega a `ACTIONS`, se documenta aquí y se
  prueba con un `metric` falso antes de habilitarla.

## 4. Runbooks (lo que harías al recibir la alerta)

| Alerta | Qué hacer |
|---|---|
| `db_core` / `db_restaurant` | `curl -s https://app.rabbitty.me/api/health` y revisar el panel de Neon |
| `db_size_mb` | Revisar retención (sesiones, outbox) y el uso en Neon |
| `db_connections` | `select count(*) from pg_stat_activity;` y buscar el proceso que no cierra |
| `ledger_gap_7d` | `node --import tsx Docs/OPS/herramientas/audit-bunz-ledger.ts --business <id>` |
| `sessions_old` | Automático: `cleanup_sessions` (vencidas > 7 días) y el planificador (vencidas > 1 día) (o esperar la acción automática) |
| `notifications_backlog` | `POST /api/cron/notifications-worker?limit=40` |
| `backup_age_hours` | Revisar `ops-scheduler` y el bucket S3 |
| `admin_2fa` | Implementar gate 2FA para admins de tenant (`ADMIN_2FA_ENFORCE` no lo lee nadie; solo silenciaba la alerta) |
| `telegram_bot` | BotFather → token nuevo → Railway `RABBITTYOPS_TELEGRAM_BOT_TOKEN` (solo admin) |
| `admin_totp_missing` | Activar TOTP a los admins de tenant (el God Admin usa `GOD_ADMIN_TOTP_SECRET` y no cuenta) |
| `admin_new_ips_24h` | Revisar sesiones de admin en el panel; si no fuiste tú, revocar |
| `app_health` | Revisar Vercel y `/api/health` de la app |
| `maintenance_age_hours` | `POST /api/cron/maintenance` con el secreto |
| `neon_config` | `neon_guard` lo corrige; si no, revisar en la consola |
| `sales_recent` | Revisar caja y cobros en 626 |
| `stale_cash_shifts` | Cerrar el turno en el POS |

## 5. Consultar el estado desde local

```bash
curl -s https://admin.rabbitty.me/api/ops/status \
  -H "Authorization: Bearer $CRON_SECRET" | jq
```

Devuelve el estado actual, conteos y el detalle de cada métrica. No expone datos
de negocio.

## 6. Cómo agregar un check

1. Añade el `out.push({ metric, value, status, detail })` en `collectInvariants`
   (`ops-health.ts`).
2. Si necesita acción, agrégala a `ACTIONS` y a `TRIGGERS` en `ops-actions.ts`.
3. Añade el runbook en la tabla de arriba.
4. Verifica con `GET /api/cron/ops-health` (o espera el ciclo) y revisa
   `ops_alert_state`.

## 6.1 Frontera con el tenant

Las ventas y el cierre de caja de un negocio **son su contabilidad**. El monitor
las registra como informativas (`ok` con detalle) y **no** avisan al fundador:
no se opera la caja de un tenant. Una caída de plataforma sí se detecta por
`app_health`, bases, outbox y respaldos.

## 7. Lo que no hace

- No mueve dinero ni corrige asientos.
- No reinicia contenedores.
- No cambia planes. La única excepción es `neon_guard`, que corrige scale-to-zero
  y el tope de CU (parámetros del compute, no datos).
- No sustituye a un APM: mide lo que puede romper la operación, no latencia de
  cada endpoint.

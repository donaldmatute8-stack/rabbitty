# Migración de Neon a una organización independiente

> Preparado el 15 de diciembre de 2026. **No se migró nada**: solo respaldo,
> restauración de prueba y runbook. La base de producción no se tocó.

## 1. Estado actual

| Dato | Valor |
|---|---|
| Organización Neon | `Vercel: donaldmatute8-stack's projects` (managed_by **vercel**) |
| Plan | **launch** |
| Proyecto activo | `rabbitty-main` (`bold-bar-83064502`) |
| Región | `aws-us-east-1` |
| Postgres | **18** |
| Extensión | `vector 0.8.7` (tablas `knowledgeChunks`, `knowledge_chunks`) |
| Tamaño | ~30 MB |
| Endpoint | `ep-square-fog-bbrges04` · 0.25–1 CU · suspend 300 s |
| Proyectos | `rabbitty-main`, `neon-rabbitty-staging`, `neon-bisque-blanket` (idle) |

Rabbitty **no usa** Postgres de Railway: app (Vercel), admin y bot (Railway) usan
este Neon.

## 2. Respaldo verificado

Comando usado (cliente PostgreSQL 18, obligatorio porque el servidor es 18):

```bash
/opt/homebrew/opt/postgresql@18/bin/pg_dump \
  --format=custom --no-owner --no-privileges \
  --exclude-schema=neon_auth --exclude-schema=drizzle \
  --file=rabbitty-<fecha>.dump "<RESTAURANT_DATABASE_URL sin -pooler>"
```

- `neon_auth` y `drizzle` se excluyen porque el rol de la app no tiene permiso
  sobre ellos (Neon Auth y migraciones legacy). La app no los usa.
- Resultado: **2.2 MB**, **1,137 objetos**, sha256 `b3ae4255f87611cce78358e9ceec89d4a1ae30459e9c45c6abfb3ccdea89a4db`.
- Archivo: `~/.local/share/rabbitty-backups/rabbitty-20261215T210336Z.dump`.
- Además, `ops-scheduler` respalda a S3 cada ~6 h.

**Restauración de prueba** (Postgres 18 local aislado, puerto 55439):

1. `CREATE EXTENSION vector` **antes** de restaurar.
2. `pg_restore --no-owner --no-privileges`.
3. Resultado: **0 errores**.
4. Conteos: 358 órdenes, 8 asientos de Bunz, 2 ciclos, 9 usuarios, 4 negocios,
   3 `knowledge_chunks`, 91 migraciones SQL.

**Hallazgo clave:** sin `vector` instalado, la restauración da 12 errores (las
tablas de conocimiento no se crean). En el proyecto nuevo hay que ejecutar
`CREATE EXTENSION vector;` antes del restore.

## 3. Qué necesito de ti

### A. Cuenta/organización nueva de Neon (la creas tú)
1. `neon.tech` → **Sign up con correo** (no “Continue with Vercel”).
2. Crear organización **Rabbitty** (o personal).
3. **API key**: Account settings → API keys → Create key (scope a la org).
4. Crear proyecto `rabbitty-main` en **AWS us-east-1**, Postgres **18**.
5. Pasarme: API key, project ID y org ID. No la compartas por chat si prefieres:
   déjala en `.env` como `NEON_NEW_API_KEY` y dime el nombre.

Con eso yo creo la base, activo `vector`, restauro el dump y verifico.

### B. Vercel (cuenta personal `donaldmatute8-stack`)
El token actual solo ve el team Pro (`deltoros-projects`), no la cuenta personal.
Para desvincular Neon de Vercel necesito una de dos:
- Que tú entres a **Vercel → Integrations → Neon** y elimines la integración
  después del corte, o
- Un token de esa cuenta (`vercel tokens create`) para hacerlo yo.

### C. Ventana de corte
Propongo **03:00–04:00 hora de Nayarit** (09:00–10:00 UTC), día hábil, con tu
confirmación. Es cuando no hay caja abierta.

### D. Límite de gasto en Railway
El MCP no expone “usage limits”; se pone en **Railway → Usage → Limits**. Hoy
`usage.hard = null` (sin tope). Ponlo, por ejemplo, en $25/mes.

### E. Un dato para decidir el oracle
¿`ORACLE_URL` está definido en Vercel (ambiente Production)? Si no está, el
servicio `rabbitty-oracle` es legacy y se puede dormir (127 MB).

## 4. Ventana de migración (cuando confirmes)

1. **Congelar escrituras**: detener `rabbitty-admin` y `rabbitty-bot` en Railway y
   poner la app en mantenimiento (o aceptar errores ~10 min a las 3 am).
2. **Dump final** con el comando de arriba.
3. **Restaurar** en el Neon nuevo (con `vector` ya creado).
4. **Verificar** conteos contra producción (órdenes, ledger, ciclos, usuarios).
5. **Cambiar variables**:
   - Railway admin y bot: `CORE_DATABASE_URL`, `RESTAURANT_DATABASE_URL`.
   - Vercel app: las mismas.
6. **Reiniciar** y verificar: `/api/health`, login OTP, POS, un pedido, un canje.
7. **Rollback** si algo falla: revertir variables a las URLs viejas; el Neon viejo
   sigue intacto.

## 5. Después del corte

1. Dejar el Neon viejo **en solo lectura** 7 días.
2. Quitar la integración **Vercel ↔ Neon**.
3. Borrar `neon-rabbitty-staging` y `neon-bisque-blanket` si no se usan.
4. Borrar el proyecto viejo y su organización gestionada por Vercel.
5. Medir un ciclo completo en el Neon nuevo (compute hours) y fijar límite.

## 6. Verificación de aceptación

- [ ] `/api/health` app y admin en `ok`.
- [ ] Conteos iguales a producción.
- [ ] Login OTP con código real.
- [ ] Un pedido de prueba y su asiento de Bunz.
- [ ] Ciclo de Bunz con cierre correcto.
- [ ] Sin errores `53000` ni `db_unreachable`.
- [ ] El Neon viejo sigue respondiendo (rollback disponible).

## 7. Lo que no se hace sin tu palabra

- No se cambia ninguna variable de producción.
- No se detiene la app ni el admin.
- No se borra ni se toca la organización actual de Neon/Vercel.

---

## 8. Estado al 15 dic 2026 (proyecto nuevo listo, sin corte)

| Dato | Valor |
|---|---|
| Organización nueva | `org-muddy-heart-63488806` · **Rabbitty's** · plan **free** · `managed_by: console` |
| Proyecto | `sparkling-shadow-12782691` · Postgres 18 · us-east-1 |
| Endpoint | `ep-bitter-voice-avx52le2` |
| Restore | **0 errores**, datos al 15 dic 21:03 UTC |
| Conteos | 358 órdenes · 8 asientos · 2 ciclos · 9 usuarios · 4 negocios · 91 migraciones |
| URIs nuevas | `~/.local/share/rabbitty-backups/neon-new-uri.txt` (permisos 600) |

### Bloqueo del plan free

La cuenta free **no permite modificar `suspend_timeout_seconds`**:

```
412 modifying the suspend interval is not permitted on this account
```

El endpoint quedó con `suspend = 0` y sigue `active` sin tráfico: está **siempre
encendido**. En free eso son ~720 h/mes contra ~192 incluidas: se agotaría en
~8 días y volvería el bloqueo.

Opciones:

1. **Subir la org nueva a Launch** (recomendado): permite suspender a los 5 min y
   tope de 1 CU. Es la misma config que ya validamos.
2. **Recrear el proyecto desde la consola de Neon** y comprobar si nace con
   suspensión de 5 min (el API lo creó con 0). Si sí, se restaura otra vez.
3. Quedarse en free con always-on: **no recomendado**, repite la caída.

### Falta para el corte

- Decidir free vs Launch (arriba).
- Acceso a la cuenta **personal** de Vercel para cambiar `CORE_DATABASE_URL` y
  `RESTAURANT_DATABASE_URL` de la app, o que las pegue el usuario.
- Ventana de 10 minutos sin escrituras (03:00 local).
- No quitar la integración Vercel↔Neon hasta 7 días después del corte: el Neon
  viejo es el rollback.

### Nota

`rabbitty-oracle` quedó en sleep mode (despierta si recibe una petición). IPFS e
IPFS-API ya estaban en sleep. KDS, realtime, landing, admin, bot y Ollama siguen
activos porque tienen tráfico o función.

---

## 9. Corte ejecutado (15 dic 2026, 21:37 UTC)

| Paso | Resultado |
|---|---|
| Dump final + restore | 358 órdenes, 0 escrituras durante la copia |
| Vercel | `CORE`, `RESTAURANT`, `VERCEL_DATABASE_URL` a la base nueva; redeploy de `app.rabbitty.me` |
| Railway admin | `CORE`, `RESTAURANT`, `MIGRATE_CORE`, `MIGRATE_RESTAURANT` actualizadas; reinició |
| Railway bot | `CORE`, `RESTAURANT`, `DATABASE_URL` actualizadas; reinició |
| Verificación | app/admin/bot con conexiones en la nueva; la vieja solo `pgbouncer` interno |
| Datos | 358 órdenes · 91 migraciones · health ok · smoke OK |
| Notificación | Telegram al fundador (inicio, éxito) |

**Estado final:** producción en el Neon nuevo (`sparkling-shadow-12782691`,
org `Rabbitty's`, Launch, 0.25–1 CU, suspensión 300 s).

### Depuración de Vercel

- **29 proyectos eliminados** de la cuenta personal.
- **Conservados**: `blockbunny`, `sofia-workspace`, `deploy-blockbunny`,
  `landing-cocodrilos`, `rabbitty-presentation`, `rabbitty`, `telegram-miniapp`.
- **Omitido**: `pandoras-media-co-dashboard` porque tiene el dominio
  `media.pandoras.finance`. Se puede borrar cuando muevas ese dominio.

### Pendientes

1. No retirar la integración **Vercel ↔ Neon** hasta el **22 dic 2026**: el Neon
   viejo es el rollback. Después, borrar el proyecto viejo y la org gestionada.
2. Endurecer el rol de la base nueva: hoy la app usa `neondb_owner`; crear un rol
   de aplicación con DML y dejar el owner para migraciones.
3. Medir compute del ciclo nuevo; si pasa de ~150 h, revisar crons.
4. La integración de Neon en Vercel puede reescribir `VERCEL_DATABASE_URL`; la app
   usa `CORE`/`RESTAURANT`, así que no la afecta, pero conviene retirarla.

---

## 10. Rol de aplicación endurecido (15 dic 2026)

La app quedó en `neondb_owner` tras el corte. Se creó `rabbitty_app` con lo
mínimo para operar:

| Permiso | Estado |
|---|---|
| `LOGIN` | sí |
| `SELECT/INSERT/UPDATE/DELETE` en todas las tablas de `public` | sí (0 tablas sin DML) |
| `USAGE/SELECT` en secuencias | sí |
| `ALTER DEFAULT PRIVILEGES` para tablas futuras del owner | sí |
| DDL (`CREATE TABLE`, `DROP`) | **no** — `permission denied for schema public` |
| `TRUNCATE` | **no** |
| `CREATE ROLE` | **no** |
| `SUPERUSER / CREATEDB / CREATEROLE` | no |

Verificado con transacción real: `insert into "webSessions" ... rollback` pasa;
`create table`, `drop table` y `truncate` son rechazados.

**Ejecutado** (15 dic 2026, 22:37–22:43 UTC) con `Docs/OPS/herramientas/rol-app-neon.py --apply`:

| Servicio | Cambio | Verificación |
|---|---|---|
| `rabbitty-bot` | `CORE`, `RESTAURANT`, `DATABASE_URL` → rol nuevo | arrancó sin `password authentication failed` |
| `rabbitty-admin` | `CORE`, `RESTAURANT` → rol nuevo (`MIGRATE_*` intactas) | health `ok` · instancia nueva (uptime 7 s) · consultas atribuidas al rol |
| App (Vercel) | `CORE`, `RESTAURANT` → rol nuevo; redeploy | health `ok` · 50 consultas nuevas atribuidas · smoke OK |

Atribución medida en `pg_stat_statements` (no en conexiones vivas, que se
escapan entre muestras): `rabbitty_app` acumuló 82 consultas y 3 657 filas.
`pg_stat_statements` quedó instalado en el proyecto nuevo como herramienta de
diagnóstico (extensión aditiva, se puede quitar con `DROP EXTENSION`).

Consecuencia esperada: las rutas legacy `/api/migrate` (admin) y
`/api/admin/migrate` (miniapp) dejan de poder alterar tablas. Es correcto: el DDL
va por `MIGRATE_*` o por `scripts/`.

## 11. Recordatorio del 22 dic (automático)

`apps/admin/src/lib/ops-reminders.ts` define fechas de operación y las evalúa en
cada ciclo del planificador (`ops-scheduler`). Dedupe en `auditEntries`
(`action = OPS_REMINDER_SENT`, `resourceId` = clave), así un reinicio no repite
el mensaje.

| Clave | Cuándo | Qué avisa |
|---|---|---|
| `vercel-neon-integration-2026-12-22` | 22 dic 2026, 09:00 CDMX | Retirar la integración Vercel ↔ Neon y borrar el proyecto viejo |

Se envía por `@RabbittyOps_Bot` al chat del fundador. **Desplegado el 15 dic 2026**
en el admin (commit `13f909f`): el planificador arrancó en la instancia nueva y
el aviso saldrá solo el 22.

## 12. Compute medido (15 dic 2026)

Neon Launch **no** expone `consumption_history` por API (`/consumption_history/v1`
y `/v2` responden 404, y el endpoint no tiene ruta de métricas), y la organización
tampoco devuelve `quota` ni `usage`. Así que se midió el patrón real con
`Docs/OPS/herramientas/neon-compute-sampler.py`: muestrea `current_state` cada
20 s por el plano de control, que **no** despierta el cómputo.

| Ventana | Activo | Lectura |
|---|---|---|
| 21:55–22:25 UTC (30 min) | 97.6% | contaminada: consultas propias del corte |
| 22:44–22:59 UTC (15 min) | 83.7% | limpia, con tráfico real de tenants |

En la ventana limpia hubo **una** suspensión: 22:49:28 → 22:51:50 (2.4 min).

Trabajo real de la base en esa ventana (`pg_stat_statements`):

| Rol | Llamadas | Ejecución acumulada |
|---|---|---|
| `rabbitty_app` | 56 | 97 ms |
| `cloud_admin` (plano de control de Neon) | 13 200 | 883 ms |

La base no está limitada por CPU: el endpoint se queda en el mínimo de **0.25 CU**.
Ojo: `pg_stat_statements` se reinicia en cada reanudación, porque el proceso de
Postgres arranca de nuevo (`pg_postmaster_start_time` = 22:51:38).

Estimación diaria (modelo propio, **no** es la factura):

| Bloque | Horas despierto |
|---|---|
| Operación 09:00–22:00 CDMX × 84% | 10.9 h |
| Noche: 11 despertares del admin × 5 min de suspensión | ~1 h |
| **Total** | **~12 h/día** |

- A 0.25 CU: **~3.0 CU-h/día ≈ 90 CU-h/mes**.
- Techo si todo corriera a 1 CU: ~360 CU-h/mes.
- Cuota incluida en Launch: **UNKNOWN** (solo visible en la consola de Neon).

Cada despertar cuesta 5 min de cómputo por `suspend_timeout_seconds = 300`.
Bajarlo a 60 s recortaría el costo nocturno ~80% a cambio de algún arranque en
frío; no se cambió porque no estaba autorizado.

## 13. Suspensión según región, giro y horario real (15 dic 2026)

Objetivo: que el costo de cómputo siga al negocio, no al reloj de un servidor.

### Hallazgo que cambia el plan

En **Launch el mínimo de suspensión es 300 s**. La API rechaza 60/120/180/240,
uno por uno, con `412 suspend interval is too short for your plan`. El ahorro de
"60 s de noche" (~80% de la cola de cómputo) **no está disponible en Launch**; sí
en Pro/Scale, donde la cuota extra costaría más de lo que ahorra.

### Lo que sí hace la política

`apps/admin/src/lib/ops-neon-suspend.ts` no adivina por ciudad ni por lista de
horarios: deriva la ventana de cada negocio de sus propios datos.

| Señal | Fuente | Efecto |
|---|---|---|
| Ventana del negocio | histograma de pedidos reales, 45 días, en su `timezone` | `rabbitty-main` (268 pedidos): 08–22 local |
| Pocos datos (< 30 pedidos) | — | ventana comercial 07–23 (conservador) |
| Giro nocturno | `businessType` (bar, club, antro, cantina, lounge…) | 17–06 locales, aunque aún no tenga pedidos |
| Piso del plan | rechazo 412 de Neon | se aprende y no se reintenta |

Efectos hoy:

- `suspend_timeout_seconds` se queda en **300 s** (piso del plan) y el log dice
  por qué; si el proyecto sube de plan, el mismo código aplica 60 s fuera de
  ventana sin tocar nada.
- La **cadencia del planificador** ya sigue la ventana real: 15 min con algún
  negocio abierto, 60 min con todos cerrados. Un club que cierra a las 5 am
  mantiene vigilancia; un café que cierra a las 21 no.
- El planificador **despierta en el borde** (apertura/cierre), no hasta 60 min
  después, para que el cambio de cadencia caiga a tiempo.

### Verificación

| Prueba | Resultado |
|---|---|
| Funciones puras (`Docs/OPS/herramientas/ops-suspend-check.ts`) | 18/18 ok |
| Piso del plan con `fetch` y base falsos (`ops-suspend-floor-check.ts`) | 9/9 ok |
| Vista previa con datos reales (`plan-suspension-preview.ts`) | ventanas y borde correctos |
| `npx tsc --noEmit` en admin | 0 errores |

### Bug encontrado

`NEON_PROJECT_ID` en Railway apunta a `bold-bar-83064502` (**proyecto viejo**, el
del rollback), no a `sparkling-shadow-12782691`. La guardia `neon_config` llevaba
administrando el proyecto equivocado desde el corte. Se corrige en el mismo
deploy: `railway variables --service rabbitty-admin --set NEON_PROJECT_ID=sparkling-shadow-12782691`.

## 14. Migración de Vercel a Pro (16 dic 2026, 04:32–04:34 UTC)

**Motivo:** el ToS de Vercel, sección 4, limita el plan Hobby a uso personal o
no comercial y permite deshabilitar proyectos "sin aviso y por cualquier razón".
Rabbitty con inquilinos que pagan no cabe ahí. No fue por cuota: el uso estaba
holgado (1.67 GB de 100 GB, 54k invocaciones de 1M).

**Equipo destino:** `deltoros-projects` (`team_IiQTmledcnDAtLzODeZ4eOSU`, plan
**pro**), cuenta `deltoro`.

**Método:** el destino es otra cuenta Vercel, así que se usó el flujo de claim,
no la transferencia de dashboard:

1. `POST /projects/{id}/transfer-request` (token del equipo origen) → código
   válido 24 h.
2. `PUT /projects/transfer-request/{code}?teamId=…` (token del destino).
3. Poll de `transferCompletedAt`.

Script: `Docs/OPS/herramientas/transfer-vercel-pro.py` (dry-run por defecto,
log en `~/.local/share/rabbitty-backups/transfer-*.log`).

**Resultado:**

| Proyecto | Dominios movidos | Variables | Tiempo |
|---|---|---|---|
| `telegram-miniapp` | `app.rabbitty.me` (+ `*.vercel.app`) | 41 | ~20 s |
| `rabbitty` | `rabbitty.me`, `www.rabbitty.me` | 3 | ~20 s |

**Las URLs no cambiaron.** Los subdominios se delegan al equipo destino; no se
renombran. `admin.rabbitty.me` no se tocó: vive en Railway
(`c1y9k7op.up.railway.app`).

**Verificación tras mover:**

| Prueba | Resultado |
|---|---|
| `app.rabbitty.me` health | `ok` · core 102 ms · restaurant 101 ms |
| Rutas `/`, `/referral`, `/chat`, `/business` | 200 |
| `www.rabbitty.me` | 200 |
| `rabbitty.me` | 308 → `https://www.rabbitty.me/` |
| `admin.rabbitty.me` | 200 (Railway, sin cambios) |
| Escritura real en la base | órdenes 358 → 359 durante la ventana |

**No viajó:** integración Vercel ↔ Neon (se retira el 22), logs de runtime y
build, monitoring, contadores de uso.

**Nuevo requisito operativo:** los scripts que tocan el proyecto
(`cutover-neon.py`, `rol-app-neon.py`) ahora usan
`VERCEL_DELTOROS_ACCESS_TOKEN` y `teamId= team_IiQTmledcnDAtLzODeZ4eOSU`;
el CLI necesita `--scope deltoros-projects`.

**Observación:** ninguno de los dos proyectos tiene vínculo Git (`link: null`).
Corresponde al flujo de despliegue manual con prebuilt, que es el que se usa.

## 15. Retiro del Neon viejo e integración Vercel (22 dic 2026)

**Verificado antes de borrar:** nueva con 389 órdenes y 4 conexiones `rabbitty_app`;
vieja con 358 órdenes y 0 conexiones de apps. Respaldo fresco `pre-retiro-*.dump` (2.5 MB).

**Servicios que todavía apuntaban al viejo** (corregido antes de borrar):
- `rabbitty-kds` (`CORE`, `RESTAURANT`) → host directo nuevo, rol `rabbitty_app`.
- `rabbitty-landing` (`CORE`) → host directo nuevo, rol `rabbitty_app`.
- `rabbitty-admin`: se eliminó `VERCEL_DATABASE_URL` (residuo al pooler viejo).
- Vercel app: se eliminó `VERCEL_DATABASE_URL` (sin uso en código).

**Retiro:** 3 recursos de Neon en el equipo viejo eliminados
(`rabbitty-main`, `neon-rabbitty-staging`, `neon-bisque-blanket`), integración
`neon` desinstalada y configuración borrada. El proyecto `bold-bar-83064502`
y la org gestionada por Vercel ya no existen; solo queda `Rabbitty's`
(`sparkling-shadow-12782691`).

## 16. Informe semanal automático (seguridad · eficiencia · sistema)

`apps/admin/src/lib/ops-reports.ts`, enganchado al planificador. Cada **lunes
09:00 America/Mexico_City** (o el primer ciclo de esa semana si el lunes no
corrió) envía por `@RabbittyOps_Bot` un resumen con:
- **SEGURIDAD:** 2FA de admins, admins sin TOTP, IPs nuevas, sesiones viejas, Telegram.
- **EFICIENCIA:** tamaño y conexiones de la base, respaldo S3, configuración Neon.
- **SISTEMA:** health de la app, ledger Bunz, turnos de caja, ventas, backlog, mantenimiento.

Dedupe en `auditEntries` (`OPS_REPORT_SENT`, `weekly:<ISO-week>`). Los avisos
inmediatos de `ops-health` siguen igual (solo cuando cambia un estado).

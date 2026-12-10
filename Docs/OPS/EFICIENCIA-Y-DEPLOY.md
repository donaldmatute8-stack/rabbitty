# Eficiencia, base de datos y reglas de deploy

> Objetivo: no exceder cuotas (Neon CU, Vercel, Railway, GitHub) y mantener la
> operación estable. Las mediciones reales requieren acceso a Neon/Vercel/Railway;
> aquí van hallazgos de código y el procedimiento exacto.

## 1. Hallazgos en el código (verificados)

| # | Hallazgo | Impacto | Acción propuesta |
|---|---|---|---|
| E1 | `postgres()` en `packages/core/src/db.ts` sin `max`, `idle_timeout` ni `connect_timeout` | Hasta 10 conexiones por instancia/cliente | Fijar `max` (3–5 en serverless; 10 en Railway) y `idle_timeout: 20` |
| E2 | `pg.Pool` del miniapp sin `max` | Hasta 10 conexiones por instancia | Fijar `max` y `idleTimeoutMillis` |
| E3 | 24 workflows cron; 5 corren cada 5 min | Minutos de Actions + invocaciones serverless | Agrupar en un “tick” o bajar frecuencia |
| E4 | Polling en chat, escáner y pagos (`setInterval`, `refetchInterval`) | Funciones egress/DB si hay muchos usuarios | Realtime donde exista; intervalos más largos en segundo plano |
| E5 | `turbo` construye por proyecto afectado, pero no hay Ignored Build Step configurado en Vercel | Builds innecesarios (docs, otro proyecto) | Configurar `turbo-ignore` por proyecto |
| E6 | Migraciones y predeploy en cada push que toca `packages/*` | Redeploy del admin por cambios de docs/packages no usados | Watch paths / paths-ignore en Railway |

No hay mediciones de producción en este documento: no tengo acceso a Neon ni a
Vercel. No se inventan cifras.

## 2. Neon: cómo bajar CU (compute)

Neon cobra **CU-hours** = tiempo de compute × tamaño. Para reducirlo:

1. **Autoscaling**: mínimo 0.25 CU, máximo ajustado a la carga real.
2. **Suspend**: activar suspensión por inactividad (5 min). En producción con
   tráfico bajo, el ahorro es directo.
3. **Pooler**: usar el endpoint pooled (`-pooler`) y conexiones cortas. En modo
   transaction, `postgres-js` debe ir con `prepare: false`.
4. **Menos conexiones**: `max` bajo por instancia; no abrir un cliente por
   request.
5. **Consultas**: índices en filtros frecuentes; evitar `select *` en tablas
   grandes; paginar.
6. **Crons**: cada ejecución despierta el compute; agrupar y bajar frecuencia.
7. **Ramas**: no dejar branches de preview activas con compute.

### Checklist SQL (ejecutar en Neon)

```sql
-- Tamaño
select pg_size_pretty(pg_database_size(current_database()));

-- Tablas más grandes
select relname, pg_size_pretty(pg_total_relation_size(relid)) as size
from pg_catalog.pg_statio_user_tables
order by pg_total_relation_size(relid) desc limit 15;

-- Índices sin uso (candidatos a revisar, no borrar a ciegas)
select relname as table, indexrelname as index, idx_scan
from pg_stat_user_indexes
where idx_scan = 0
order by pg_relation_size(indexrelid) desc limit 20;

-- Conexiones por estado
select state, count(*) from pg_stat_activity group by 1 order by 2 desc;

-- Consultas activas largas
select pid, now() - query_start as duration, left(query, 120)
from pg_stat_activity
where state = 'active' and now() - query_start > interval '5 seconds';

-- Cache hit
select sum(blks_hit) * 100.0 / nullif(sum(blks_hit + blks_read), 0) as cache_hit_pct
from pg_stat_database where datname = current_database();
```

Si `cache_hit_pct` < 95 % o hay tablas gigantes sin índice, ahí está el consumo.

## 3. Vercel: builds y funciones

- **Ignored Build Step** por proyecto: `npx turbo-ignore <workspace>`. Evita
  reconstruir la app cuando solo cambian docs u otro proyecto.
- **Build local + prebuilt** para despliegues controlados:
  `vercel build --prod` y `vercel deploy --prebuilt --prod`.
- **Cache**: dependencias y `.next/cache`; no limpiar en cada build.
- **Funciones**: preferir `no-store` solo donde haga falta; el feed y el menú
  pueden cachear 30–60 s.
- **Imágenes**: ya hay `unoptimized` en la app; no encender optimización sin
  medir.

## 4. Railway: deploys y crons

- **Watch paths**: desplegar el admin solo con cambios en `apps/admin`,
  `packages/api`, `packages/core`, `packages/database-*` y `pnpm-lock.yaml`.
  Ignorar `Docs/`, `landing-page/`, `telegram-miniapp/`.
- **Predeploy**: migraciones y schema-guard; si falla, el contenedor anterior
  sigue vivo (fue lo que pasó con `0054`). Revisar siempre el deploy, no solo el
  health.
- **Healthcheck**: `/api/health` con commit; el deploy no está “listo” hasta que
  el commit coincide.
- **Crons**: los de negocio en Railway; los de GitHub que solo hacen `curl` se
  pueden consolidar.

## 5. Reglas duras de push y deploy (propuestas)

1. **Un push, un motivo**: no mezclar docs con código de producción.
2. **Docs no despliegan**: `paths-ignore` o Ignored Build Step.
3. **Lote probado**: typecheck + tests + build antes del push.
4. **Deploy con autorización explícita**: “dale al deploy”. Nunca automático por
   commit.
5. **Orden con migraciones**: predeploy primero; si falla, no hay deploy.
6. **Un deploy por día** salvo incidente; los cambios se acumulan en local/rama.
7. **Health con commit**: verificar que el commit desplegado es el esperado.
8. **Rollback escrito** antes de desplegar.

## 6. Qué necesito para medir de verdad

- Acceso de lectura a **Neon** (API/CLI o que ejecutes el checklist y me pases
  los resultados).
- Acceso a **Vercel** (proyecto del miniapp) para ver builds y funciones.
- Acceso a **Railway** (ya lo tienes tú) para watch paths y logs.

Con esos datos se ajustan `max` de conexiones, índices y frecuencia de crons con
números, no con suposiciones.

## 7. Medición real (2026-12-10) y cambios aplicados

Base de producción (Neon, host `c-15`, PostgreSQL 18.7):

- Tamaño total: **30 MB**; `max_connections` 112; `shared_buffers` 16 MB.
- Cache hit **98.9 %**; sin consultas activas > 5 s.
- Conexiones: 12 `null` (proxy/Neon), 3 idle, 1 activa.

Puntos calientes:

| Tabla | Filas | Tamaño | Seq scans | Idx scans |
|---|---|---|---|---|
| `orders` | 343 | 280 kB | 214.561 | 208.107 |
| `order_items` | 555 | 248 kB | **17.897** | **0** |
| `payments` | 310 | 176 kB | **22.434** | **0** |
| `auditEntries` | 1.251 | 336 kB | 1.077 | 0 |
| `webSessions` | 1.133 | 544 kB | 395 | 89.847 |
| `ops_health_snapshots` | 12.275 | 3,5 MB | 388 | 0 (índices) |

Hallazgo: `order_items` y `payments` **no tenían índice por `orderId`**; cada
lectura hacía seq scan. `webSessions` tenía **1.118 de 1.133 expiradas** y no se
limpiaban.

Cambios aplicados (pendientes de deploy):

1. Migración `0057`: índices `order_items(orderId)`, `payments(orderId)`,
   `auditEntries(createdAt)`.
2. Conexiones: `max` 5 y timeouts en `packages/core`; `max` 3 en los pools del
   miniapp.
3. Cron diario `/api/cron/maintenance`: borra sesiones expiradas > 7 días
   (`maintenance-cron.yml`).

Pendiente de decidir:

- `ops_health_snapshots` no guarda fecha; para podar hace falta añadirla o
  limitar por métrica. 3,5 MB; no urgente.
- `prepare: false` si el pooler de Neon está en modo transaction.
- Consolidar los 24 crons (5 cada 5 min) en un solo “tick”.
- Ignored Build Step en Vercel y watch paths en Railway.

### Despliegue verificado (2026-12-10, commit b03e930f)

- Migración `0057` aplicada a las 03:05:54; índices creados:
  `order_items_order_idx`, `payments_order_idx`, `auditEntries_created_idx`.
- Admin y app en `b03e930`; smoke OK.
- 626 sin cambios: menú/pedidos/mesas activos, `servicesEnabled=false` (café),
  Bunz sí y tarjeta no (Connect pendiente).
- `agenda`, `services` y `orders` responden 200 con sesión.
- Conexiones tras el deploy: 16 proxy/null, 6 idle, 1 activa (pool 10 en Railway).
- Pendiente: cron de mantenimiento a las 09:30 UTC (sesiones expiradas) y medir
  CU en Neon después de 24 h.

### Acciones ejecutadas en Vercel/Railway (2026-12-10)

- **Ignored Build Step** configurado vía API en `telegram-miniapp`
  (`cd .. && npx turbo-ignore telegram-miniapp`) y `rabbitty`
  (`cd .. && npx turbo-ignore landing-page`). Verificado: el deployment de un
  commit de solo config se canceló por skip.
- **Cron de Vercel**: el plan permite uno; se registró
  `/api/cron/maintenance` a las `0 9 * * *` (`CRON_SECRET` ya existía en
  Production). Se retiró el workflow de GitHub para no duplicar ni depender de
  sus horarios desfasados.
- **Railway**: existe `rabbitty-cron-5m` y ejecuta `notifications` y `waitlist`
  cada 5 min. Es el punto natural para consolidar los crons de GitHub de 5/15
  min y ahorrar minutos/despertares. Pendiente: watch paths y migrar Config as
  Code (el propio Railway avisa que `railway.json/toml` se deprecia en 2027).
- **services activo**: el nicho `barbershop` (y `services`, `fitness`) ya tenía
  `services:true`; no había que tocarlo. Se activó `capabilities.services` en
  Ka13 (sandbox) para probar portal y ficha: `servicesEnabled=true` y el
  servicio “Prueba diagnóstico” quedó activo.

### Watch paths y crons (2026-12-10, tarde)

- `railway.json` tenía `watchPatterns: ["*"]`, que **anulaba el filtro**: todo
  push reconstruía todos los servicios. Ahora solo rutas de código, `scripts/`,
  lockfile y `railway.json`. Un push de `Docs/` ya no despliega.
- Los tres crons de 5 min (`chat-outbox`, `bunzy-connect`, `realtime-outbox`) se
  consolidaron en un solo workflow (`cron-fast.yml`): un job, tres pasos y
  resultado agregado. Menos overhead de runners.
- `notifications` y `waitlist` ya los ejecuta `rabbitty-cron-5m` (Railway), pero
  **no** se retiraron sus workflows hasta confirmar que el endpoint es el mismo
  (el de GitHub usa `?limit=40` en notifications). Riesgo de perder trabajo.
- Migración de Config as Code (`railway.json` → `.railway/railway.ts`) pendiente:
  el aviso es de 2027; se hará en una rama y se probará antes de aplicar.
- Verificado: admin en `4219e82e` (config aplicada), app en `b03e930` (el commit
  de config se ignoró, como debe), smoke OK, `cron-fast` activo.

# Límites y consumo — regla para no volver a toparnos

> Escrito el 12 de diciembre de 2026, después de que Neon bloqueara la base por
> cuota agotada. Aplica a todo el stack, con o sin tenants nuevos.

## 0. La regla dura

**Ningún proceso puede despertar la base más de una vez cada 10 minutos en
horario de operación, ni más de una vez por hora de noche.**

Neon suspende el cómputo a los 5 minutos de inactividad. Un cron cada 5 minutos
equivale a tener la base encendida 720 horas al mes; el plan gratis incluye ~192.
Ese solo detalle agotó la cuota con **un** tenant.

Si una tarea necesita menos de 10 minutos de latencia, se resuelve con
piggyback en la petición del usuario, no con otro cron.

## 1. Estado medido (12 dic 2026)

| Recurso | Plan | Consumo | Nota |
|---|---|---|---|
| Neon | **launch** (actualizado 12 dic 23:34 UTC) | periodo 12 dic – 1 ene | Se encontró la causa: scale-to-zero estaba en 0 (siempre encendido) |
| Railway | hobby | $6.17 del periodo (30 %), proyección **$14.01**, factura nov **$24.59** | 22 servicios en 7 proyectos |
| Vercel | hobby | sin cargo | 37 proyectos, 2 activos; historial ya depurado |
| Base | — | 30.2 MB | 1 tenant real |

## 1.1 Causa raíz encontrada (12 dic)

El endpoint `ep-square-fog-bbrges04` tenía:

| Ajuste | Antes | Ahora |
|---|---|---|
| `suspend_timeout_seconds` | **0 (nunca suspende)** | 300 s (5 min) |
| `autoscaling_limit_max_cu` | 8 CU | **1 CU** (0.25 min) |
| Defaults de computes nuevos | 8 CU | **1 CU** (el diálogo de Neon solo aplica a nuevos) |

Con 0, Neon estaba encendido 24/7 sin importar los crons: ~720 h/mes contra ~192
del plan gratis. Esa era la causa, no el tráfico. El tope de 8 CU también permitía
picos de costo; con un tenant, 2 CU sobra.

Además hay **tres proyectos** en la organización: `rabbitty-main` (activo),
`neon-rabbitty-staging` (2 endpoints idle) y `neon-bisque-blanket` (idle). Los dos
últimos conviene borrarlos si no se usan: ocupan almacenamiento y confunden.

Nota: la API pública de consumo (`consumption_history`) está limitada a planes
Scale; en Launch los números exactos se leen en la consola. La configuración sí
se puede auditar y ajustar por API.

## 2. Qué despierta la base hoy

| Fuente | Cadencia | Acción |
|---|---|---|
| `rabbitty-cron-5m` (Railway) | **10 min** (antes 5) | hecho 12 dic |
| `cron-fast.yml` (GitHub) | **10 min** (antes 5, 3 endpoints) | hecho 12 dic |
| `ops-scheduler` (admin) | 15 min día / 60 noche | correcto |
| `maintenance` (Vercel) | 1 vez al día | correcto |
| Uso real del POS y la app | según operación | inevitable y deseable |

Con los dos de 5 minutos, la base nunca duerme. Ese es el problema, no el tráfico.

## 3. Servicios de Railway: dónde está el gasto

CPU promedio y RAM máxima de 7 días (Rabbitty-Oracle):

| Servicio | CPU (cores) | RAM | Decisión |
|---|---:|---:|---|
| rabbitty-ipfs | 0.0112 | 282 MB | **pausar** (mayor CPU, sin uso operativo) |
| rabbitty-admin | 0.0039 | 290 MB | queda |
| Redis | 0.0021 | 6 MB | queda |
| rabbitty-bot | 0.0010 | 90 MB | queda |
| rabbitty-realtime | 0.0009 | 70 MB | evaluar |
| rabbitty-kds | 0.0002 | 245 MB | queda (626 lo usa) |
| rabbitty-landing | 0.0001 | 170 MB | **pausar** (duplicado en Vercel) |
| rabbitty-oracle | 0.00006 | 123 MB | evaluar |
| rabbitty-ollama | 0.00002 | 141 MB | **pausar** |
| rabbitty-cron-5m | ~0 | 13 MB | queda, con nueva cadencia |
| rabbitty-ipfs-api | 0 | 26 MB | **pausar** |

Pausar `ipfs`, `ipfs-api`, `ollama` y `landing` libera ~620 MB (42 % de la RAM de
Rabbitty) y al mayor consumidor de CPU.

Fuera de Rabbitty hay 9 servicios en 6 proyectos (ark, audit, sofia ×3, bioguard
×2, panroa, fiscomind). Si están encendidos sin uso, también se pagan: revisar
uno por uno antes de decidir.

## 4. Presupuesto por tenants (estimación)

| Tenants | Base | Conexiones | Vercel | Railway | Neon |
|---|---|---|---|---|---|
| 1 (hoy) | 30 MB | 3–10 | hobby alcanza | ~$14/mes | free alcanza **si** duerme |
| 5 | ~150 MB | 10–25 | hobby alcanza | ~$18/mes | free justo; medir |
| 10 | ~300 MB | 25–50 | revisar invocaciones y banda | ~$25/mes | **plan de pago probable** |

La base es compartida; el costo fijo son los servicios y los crons, no el número
de negocios. Lo que crece con tenants es tráfico, conexiones y tamaño.

## 5. Acciones y ahorro esperado

| # | Acción | Ahorro | Riesgo |
|---|---|---|---|
| 1 | Crons de 5 min → 10–15 min | deja dormir Neon; −50 a −70 % de cómputo | latencia de colas de hasta 15 min |
| 2 | IPFS e IPFS-API en **sleep mode** (hecho) | duermen sin tráfico | despiertan si algo los llama |
| 3 | Revisar los 6 proyectos ajenos | variable | apagar algo que sí se usa |
| 4 | Limpiar proyectos Vercel muertos | 0 $, menos ruido | ninguno |
| 5 | Retención de sesiones/outbox | base más chica | ninguno |


### Verificado antes de tocar servicios (12 dic)

- **Ollama se usa**: `bunzyRag.ts` y `api/bunzy/kb` lo usan para embeddings; admin,
  bot y oracle apuntan a `rabbitty-ollama`. **No se pausa.**
- **IPFS/IPFS-API**: el código no lee `RAILWAY_SERVICE_RABBITTY_IPFS*`; el anclaje
  legal usa `PANDORAS_IPFS_RPC_URL` (nodo externo). Quedaron en **sleep mode**.
- **Landing**: es el backend del comodín de landings de tenants. Verificado con
  slugs reales: `626cafe.rabbitty.me` y `demo-lead-cafe.rabbitty.me` responden
  200; `bull-box.rabbitty.me` da 404 por estar archivado. **Se queda.**

## 6. Checklist mensual (15 minutos)

1. Neon → Usage: compute hours, data transfer, storage. Si compute > 60 % antes
   de la mitad del ciclo, bajar cadencia o subir plan.
2. Railway → Bill: proyección y factura. Comparar con el mes anterior.
3. Vercel → Usage: invocaciones, banda, build minutes.
4. Base: `pg_database_size` (hoy 30 MB) y filas de `webSessions` y
   `notifications_outbox`.
5. Revisar que no haya un cron nuevo cada 5 minutos.

## 7. Lo que no se hace

- No se agrega un cron de 5 minutos sin justificarlo aquí.
- No se deja un servicio encendido "por si acaso".
- No se sube de plan para tapar un consumo que se puede bajar.
- No se migra de base con el sistema en operación para "ganar cuota": el plan
  nuevo tiene la misma cuota y la migración sin dump pierde datos.


## Decisión 22 dic 2026

- **IPFS / IPFS-API en Railway**: pausados (0 réplicas, región `iad`). El código usa el nodo IPFS externo de Pandoras (`PANDORAS_IPFS_RPC_URL`), no estos servicios.
- **rabbitty-oracle**: **se queda**. Se comprobó que `telegram-miniapp/src/lib/oracle-client.ts` lo llama (`ORACLE_URL`) desde `/api/business/scan/mint` (minteo on-chain).
- **Auto-deploy eliminado** en los 5 servicios conectados a GitHub. Deploy manual con `scripts/deploy-railway.sh <servicio>`.
- **Límites Railway**: workspace soft $20 / hard $30.

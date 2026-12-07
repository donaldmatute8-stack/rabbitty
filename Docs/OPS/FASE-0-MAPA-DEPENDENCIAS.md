# Fase 0 — Mapa de dependencias y fronteras congeladas

**Fecha:** 2026-12-06
**Estado:** Fase 0 ejecutada; Fase 1 corte 1 (auth → core) y corte 2 (feed por gateway) desplegados.
**Herramienta:** `packages/api/src/test/architecture/importBoundaries.test.ts` (corre en la suite normal).

---

## 1. Qué se hizo

1. **Mapa de dependencias real** entre apps y paquetes del monorepo (escaneo de imports
   estáticos, dinámicos y `require` en `src/`).
2. **Trinquete de fronteras** en CI: las apps cliente ya no pueden agregar acceso directo
   a la base; las violaciones actuales están en un baseline y **solo pueden encoger**.
3. **Regla documentada** y verificada con una prueba real: al agregar un import de
   `@rabbitty/database-core` en `telegram-miniapp`, la suite falla con el archivo exacto.

## 2. Mapa actual (conteo de imports por arista)

| Desde | Hacia | Imports |
|---|---|---|
| apps/admin | packages/api | 136 |
| apps/admin | packages/database-core | 41 |
| apps/admin | packages/database-restaurant | 23 |
| apps/admin | packages/auth | 25 |
| apps/admin | packages/ui | 115 |
| apps/kds | packages/api | 9 |
| apps/kds | packages/auth | 6 |
| apps/kds | packages/database-restaurant | 1 |
| apps/kds | packages/events | 1 |
| apps/pos | packages/api | 4 |
| apps/pos | packages/auth | 4 |
| apps/pos | packages/ui | 18 |
| landing-page | packages/legal | 3 |
| packages/api | packages/core | 4 |
| packages/api | packages/database-core | 74 |
| packages/api | packages/database-restaurant | 119 |
| packages/core | packages/database-core | 1 |
| packages/core | packages/database-restaurant | 1 |
| packages/api | packages/events | 14 |
| packages/api | packages/legal | 5 |
| packages/auth | packages/core | 3 |
| telegram-miniapp | packages/database-core | 3 |
| telegram-miniapp | packages/database-restaurant | 53 |
| telegram-miniapp | packages/api | 35 |
| telegram-miniapp | packages/events | 4 |
| telegram-miniapp | packages/legal | 3 |
| telegram-miniapp | packages/ui | 19 |
| telegram-miniapp | packages/capacitor-rabbitty-scanner | 9 |

**Lectura:** el `admin` es hoy el “servidor” (API + dominio + datos); la app móvil es
su propio backend (43 imports de base en 37 archivos). No hay aristas app→app ni
paquete→app, y `@rabbitty/ui` está limpio (solo se importa a sí mismo).

## 3. Reglas que ahora se verifican

| Regla | Qué prohíbe | Estado |
|---|---|---|
| `client-imports-db` | `telegram-miniapp`, `landing-page`, `apps/pos`, `apps/kds` importando `@rabbitty/database-core`/`-restaurant` | **43 imports en 37 archivos** (baseline; todas las lecturas salieron y los comandos ya crean pedidos; el chat conserva respaldo local temporal) |
| `package-imports-app` | que un paquete importe una app | 0 violaciones |
| `app-imports-app` | que una app importe otra app | 0 violaciones |
| `ui-imports-business` | que `@rabbitty/ui` importe api/auth/database | 0 violaciones |
| `auth-imports-api` / `core-imports-api` | que la base dependa del API | 0 violaciones (invertida en Fase 1) |

El **admin queda fuera de la regla 1 a propósito**: hoy hospeda el API y el dominio.
Se moverá en la Fase 1 (gateway). Si se aplicara hoy, el baseline sería de 64 imports
más y no cambiaría nada.

## 4. Deuda estructural detectada (para Fase 1)

1. **La app móvil es su propio backend** (49 archivos con SQL directo). Es el objetivo
   principal del gateway: cada ruta debe pasar a un contrato del API.
2. ~~Dependencia invertida `packages/auth → packages/api`~~ **Resuelto (Fase 1, corte 1):**
   `getCoreDb`, `crypto`, `god2fa` y `dbSsl` viven en `@rabbitty/core`; auth y api
   dependen de core y ya no hay arista auth → api. `@rabbitty/api` mantiene
   re-exports para no tocar a los consumidores.
3. **`apps/kds` con acceso directo a la base** (1 import) y 9 al API; el KDS puede vivir
   solo con contratos y eventos.
4. **`packages/api/routers/pos.ts` ~4.8k líneas**: señal de que el dominio POS necesita
   separarse por casos de uso (no por servicio) antes de extraerlo.

## 5. Cómo se usa el trinquete

- Correr la suite (`pnpm --filter @rabbitty/api test`). Si una app cliente agrega un
  import de base, falla con `client-imports-db:<archivo>`.
- Para cerrar una frontera ya existente: mueve el archivo al API, corre la suite y
  **recorta** `import-boundaries-baseline.json`. Nunca agregues entradas nuevas.
- La prueba también avisa (sin fallar) cuando una entrada del baseline quedó obsoleta,
  para mantenerlo en orden.

## 6. Fase 1 en curso

1. ~~Invertir `auth → api`~~ **Hecho** (`@rabbitty/core`).
2. **Corte 2 (hecho):** el **feed** se sirve por el gateway interno
   (`GET /api/internal/reads`, secreto servidor-a-servidor). La app responde con
   `x-feed-source: gateway` y la paridad fue exacta (mismo id y hash del catálogo).
3. **Corte 3 (hecho):** se retiró el SQL de respaldo del feed. Si el gateway falla se
   sirve la última copia buena por 10 min (`x-feed-source: stale`); sin copia, 503.
4. **Corte 4 (hecho):** el **detalle de negocio** (`business/[id]`) también se lee por
   el gateway (`kind=business`). La app responde `x-business-source: gateway|stale|
   unavailable`; un 404 del API se respeta (no se sirve copia de algo que ya no
   existe). `orderingStatus` pasó al API y la app solo lo re-exporta.
   Baseline recortado: 54 imports en 47 archivos.
5. **Corte 5 (hecho):** `bunz/discover` y `pos/menu` también se leen por el gateway.
   Bunz reenvía la identidad ya verificada por la app (`x-rabbitty-user`, solo
   detrás del secreto interno); la copia stale está separada por Rabbitter.
   `searchText` pasó a `@rabbitty/core` (lo usan cliente y servidor).
   Baseline recortado: 52 imports en 45 archivos.
6. **Corte 6 (hecho):** `pay/capabilities` y `rabbit-chair/slot` se leen por el
   gateway. Capacidades es fail-closed (si no hay datos, el carrito deja la
   tarjeta oculta y el checkout sigue recalculando); el pase reenvía la
   identidad verificada y su copia stale está separada por Rabbitter.
   Baseline recortado: 50 imports en 43 archivos.
7. **Corte 7 (hecho):** `orders/active` y `track/[orderId]` se leen por el
   gateway. Pedidos activos exige identidad y su copia stale está separada por
   Rabbitter; seguimiento es público por UUID y respeta el 404. Solo lectura:
   no tocan pagos, Bunz ni estados.
   Baseline recortado: 48 imports en 41 archivos.
8. **Corte 8 (hecho):** `pay/context` y `pay/receipt` se leen por el gateway.
   El rate limit y la firma del token de flujo se quedan en la app (su secreto
   vive ahí); el admin solo devuelve el contexto ya recortado y respeta 403/404.
   Baseline recortado: 46 imports en 39 archivos.
9. **Corte 9 (hecho):** el **historial** (ledger Bunz + pagos fiat) se lee por
   el gateway. Paridad verificada con una sesión real antes y después del
   despliegue (mismas 10 entradas, mismo hash); copia stale separada por
   Rabbitter. Solo lectura: no escribe ni recalcula saldos.
   Baseline recortado: 45 imports en 38 archivos.
10. **Corte 10 (hecho):** primer corte de **escrituras**. Nuevo canal
    `POST /api/internal/commands` (secreto interno + identidad verificada) y
    primer comando: `request-cash` (pedir la cuenta). La app conserva sesión y
    rate limit; el comando es idempotente por estado y pasa por
    `withOrderMutation`. No cobra ni mueve Bunz.
    Baseline recortado: 43 imports en 37 archivos.
11. **Corte 11 (hecho):** segundo comando, `create-chat-order`. La creación de
    la orden del pedido por chat vive en el API (`withOrderCreate`); la app
    conserva conversación, mensaje y notificación. Si el comando falla, el chat
    sigue igual que antes (el mensaje se manda y la orden se carga en el POS).
    Respaldo: si el comando no confirma, la app crea la orden localmente (patrón
    del feed) para no depender de un salto de red en plena operación. Se retira
    en el corte 11c, cuando el comando tenga historial en producción.
    Baseline: 43 imports en 37 archivos.
12. **Corte 12 (hecho):** preparación del checkout. La aritmética del dinero
    (IVA incluido, redondeo y dirección de entrega) se movió a
    `@rabbitty/api/services/checkoutMath` con **pruebas de equivalencia** contra
    las fórmulas originales (5.000 casos). La ruta la usa; no cambia ningún
    cálculo ni la topología. Es el paso previo para comandar el checkout.
13. **Corte 13 (hecho):** checkout en **sombra**. El API recalcula totales
    (IVA incluido) y comisión sin escribir (`kind=preview-checkout`) y la app
    compara con lo que creó. Resultado en `x-checkout-shadow`
    (`ok|mismatch|skipped|unavailable`); nunca cambia la respuesta.
    Validado con un pedido real en **Ka13** (sandbox): `ok`, total $75,
    idempotente y cancelado sin pagos. Cubre solo el camino de orden nueva.
14. **Corte 14 (hecho):** **inversión del checkout en sandbox**. En negocios
    sandbox el API crea la orden y los ítems (`kind=create-checkout-order`) y la
    app solo notifica; 626 sigue con el flujo local. Respaldo local si el
    comando no confirma, con idempotencia por clave única (no duplica).
    Validado en Ka13: `x-checkout-create: command`, total correcto, reintento
    idempotente y cancelación limpia.
15. **Corte 14c/14d (hecho):** la inversión se extiende a **todos los negocios**
    para pedidos con sesión (los anónimos de QR siguen locales). Orden e ítems
    se insertan en una sola transacción; la app compara el total del API con el
    suyo y registra desvíos > $0.01. El alta local queda como respaldo.
    Pendiente: prueba real en 626 y, después, retirar el respaldo (baja el
    baseline de escritura).
16. **Corte 15 (hecho):** el KDS ya no importa el esquema de restaurante: la
    validación de estación vive en `kdsContext` (`stationBelongsToBranch`).
    Fronteras: **41 imports en 35 archivos**.
17. **Corte 11c (hecho):** `create-chat-order` validado en Ka13
    (`posSource=command`); se retiró el alta local del chat. Si el comando
    falla, el mensaje se manda igual y la orden se carga en el POS.
    ADR-018: 30 archivos / 120 escrituras.
18. Siguiente: Bunz en Ka13 (sin débito real) y KDS por eventos.
19. Después: KDS por eventos.
20. Al terminar cada corte: recortar el baseline; la meta es que quede vacío.

## 7. Estado de validación (2026-12-07)

### Validado en producción / sandbox

- **Pre-cuenta del POS**: botón "Pre-cuenta" imprimió correctamente en la
  térmica, sin cobrar ni crear orden. Validado por operación en 626.
- **Inversión del checkout en sandbox (Ka13)**: `create-checkout-order` crea
  orden e ítems en una transacción; totales y propina correctos, reintento
  idempotente, cancelación limpia.
- **Pedido por chat**: `create-chat-order` confirmado (`posSource=command`);
  se retiró el alta local.
- **Bunz, camino de error**: un cobro por encima del saldo responde
  `INSUFFICIENT_BUNZ`, **sin débito, sin asiento nuevo y sin cambio de saldo**.
  La orden pendiente que crea el checkout se canceló.
- **KDS**: valida la estación con `stationBelongsToBranch` y ya no importa el
  esquema de restaurante. Fronteras: 41 imports / 35 archivos.

### Pendiente de terceros

- **Inversión del checkout en 626**: falta un pedido real pequeño desde la app
  (1 producto, para llevar, **efectivo**, no Bunz) y anotar total del cliente vs.
  total del POS. Es lo único que falta para retirar el alta local (respaldo).
- **Bunz, débito real**: pendiente de autorización explícita; el asiento se marca
  sandbox pero el saldo sí se descuenta.
- **2FA Admin/Afiliado**: falta prueba con cuenta de afiliado antes de
  `ADMIN_2FA_ENFORCE=1`.
- **TLS de la app**: requiere el host real de `CORE_DATABASE_URL` en Vercel.
- **Impresos y Wallet**: pruebas físicas (dispositivo).

### KDS: en pausa (decisión)

626 no tiene cocina en operación, así que no hay usuario real para validar
eventos. El KDS actual usa SSE sobre el bus y conserva `refetchInterval` como
respaldo: **no se cambia nada** por ahora.

- Se retoma cuando exista un negocio con cocina real.
- Opcional: validar reconexión en Ka13 con una estación sandbox, sin valor
  operativo inmediato.
- Trabajo futuro: retirar el sondeo y dejar el bus como única fuente, con
  reconexión y deduplicación probadas.

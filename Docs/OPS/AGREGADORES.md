# Agregadores: estado, requisitos y plan

> Revisión 2026-12-10. Fuente: código, variables de Railway y base de producción.

## 1. Estado real

| Pieza | Estado |
|---|---|
| Código de ingesta | `packages/api/src/services/aggregatorOrders.ts` (UBER_EATS, RAPPI, DIDIFOOD) |
| Webhook | `apps/admin/src/app/api/aggregators/webhook/route.ts`; firma de Uber Eats |
| Conexiones (`aggregator_connections`) | **0 filas** |
| Credenciales Uber Eats en admin | **Ausentes** (`UBER_EATS_CLIENT_ID`, `_CLIENT_SECRET`, `_ENV`) |
| `AGGREGATOR_WEBHOOK_SECRET` | Presente |
| Uber Direct (reparto) | Configurado aparte (`UBER_DIRECT_*`); no es marketplace |
| UI para conectar tienda | **No existe** |
| Rappi / Didi | **No integrados** (solo tipo y formato legacy) |

Por eso Uber Eats no está activo: **no es solo la aprobación del negocio**; no
hay conexión creada ni credenciales de la API de Uber Eats.

## 2. Qué necesitamos para activar Uber Eats

1. **Tienda aprobada en Uber Eats** y su `storeId` (Uber Eats Manager).
2. **Credenciales de integración** (Uber Developer): `UBER_EATS_CLIENT_ID`,
   `UBER_EATS_CLIENT_SECRET`, `UBER_EATS_ENV` (`sandbox`/`production`) en
   Railway del admin.
3. **`AGGREGATOR_WEBHOOK_SECRET`** (ya está) y registrar el webhook en Uber:
   `https://admin.rabbitty.me/api/aggregators/webhook`.
4. **Crear la conexión** en `aggregator_connections`:
   `provider=UBER_EATS`, `branchId` de 626, `storeId`, `status=CONNECTED`,
   `autoAccept`, `deliveryMode=PLATFORM|BYOC`.
5. **Mapeo de catálogo** (`aggregator_menu_map`) o dejar el placeholders por
   nombre; sin mapeo, cocina/ticket muestran el nombre del marketplace.
6. **Prueba sandbox**: pedido de prueba → orden pagada, visible en POS y en
   `/business/orders` (LITE).

## 3. Rappi y Didi Food

No se pueden activar hoy:

- Requieren acuerdo de partner y credenciales propias.
- Cada una tiene su formato y **firma de webhook**; el código solo soporta el
  formato legacy/simple (pruebas internas).
- Falta mapeo de tienda y catálogo.

Estimación: una integración por proveedor (webhook firmado, normalizador,
credenciales, mapeo y pruebas).

## 4. Qué podemos tener ya

- **Uber Eats**: todo el backend está listo; solo faltan datos externos
  (credenciales + `storeId` + webhook) y crear la conexión.
- **Rappi/Didi**: no; hay que construirlas.

## 5. Plan recomendado

1. Añadir una pantalla **God → Integraciones → Agregadores** para crear/editar
   la conexión (provider, sucursal, storeId, autoAccept, deliveryMode) y validar
   credenciales.
2. Configurar `UBER_EATS_*` en Railway y el webhook en Uber.
3. Probar un pedido sandbox en 626 y verlo en POS y `/business/orders`.
4. Solo después, evaluar Rappi/Didi con sus contratos.

## 6. Riesgos

- Sin mapeo de catálogo, cocina recibe nombres del marketplace.
- `autoAccept=false` exige que alguien acepte; si nadie mira el POS, el pedido
  se pierde. Para 626 conviene `autoAccept=true` al inicio.
- Un webhook sin firma (Rappi/Didi) es un riesgo de pedidos falsos: no se
  activa hasta tener validación.

---

## 7. Flujo del negocio (lo que ve el tenant)

Implementado en `telegram-miniapp/src/app/business/marketplace/page.tsx` (portal
LITE) y en el admin (`/restaurant-sync`, tarjeta Uber Eats). Ambos usan la misma
capa: `packages/api/src/services/marketplace.ts`.

Entradas en la app: tarjeta **Marketplace** en el panel móvil del afiliado
(`MobileAffiliateDashboard`), ítem en el sidebar del portal para LITE y
`/business/marketplace` directo. En el admin, la tarjeta de Uber Eats ya existía.

Pasos que muestra la app, en orden:

1. **Alta en Uber Eats** (manual): el negocio se da de alta en
   `https://merchants.ubereats.com`. Uber aprueba la tienda y emite el `storeId`.
2. **Guardar Store ID**: el negocio pega el identificador. Aquí se valida que la
   sucursal sea suya y que el `storeId` no esté ya ligado a otra sucursal.
3. **Rabbitty ↔ Uber** (bloqueado, no depende del tenant): credenciales
   `UBER_EATS_*` de la plataforma.
4. **Publicar menú**: sale del catálogo real de la sucursal.
5. **Primer pedido**: se marca solo cuando entra una orden.

Reglas duras:

- El `storeId` es del negocio y **no se inventa**; sin él la conexión queda
  `PENDING` y no puede recibir webhooks (la resolución es por `storeId`).
- Si faltan credenciales de plataforma, la UI dice "guardado" y **no** "conectado".
- Rappi y DiDi aparecen como "Próximamente" con el motivo: no hay integración ni
  convenio. No se ofrece lo que no existe.

## 8. Recordatorio de registro incompleto

`listIncompleteMarketplaceSetups()` (mismo servicio) devuelve solo conexiones que
el negocio ya empezó y no terminó: `storeId` nulo o `status = PENDING`. El cron
diario de mantenimiento manda **push + campana** al dueño con ruta
`/business/marketplace`.

- Dedupe mensual (`dedupeKey = marketplace_pending_<businessId>_<AAAA-MM>`).
- Tope de cortesía: 90 días desde que se creó la fila de conexión.
- Nadie que no haya empezado el registro recibe avisos.
- 626 Café quedó marcado como interesado (`PENDING`, sin `storeId`) para que su
  dueño reciba la guía. Para retirarlo: `status = 'DISABLED'` o borrar la fila.

## 9. Uber rides (transporte) — no es agregador

`telegram-miniapp/src/app/move/page.tsx`, entrada desde el chat y desde la ficha
de afiliado. Es un **deep link** a la app de Uber (`uber://riderequest` en nativo,
`m.uber.com` en web): Uber calcula precio, asigna conductor y cobra. No usa API,
ni credenciales, ni convenio, y **no depende de afiliados**.

- `NEXT_PUBLIC_UBER_CLIENT_ID` **no está configurado** (verificado en el bundle
  desplegado: aparece `process.env.NEXT_PUBLIC_UBER_CLIENT_ID||""` sin sustituir)
  ni en Vercel ni en Railway. Es opcional: sin él se usa el esquema estándar y se
  cae a `m.uber.com`.
- Para obtenerlo: `developer.uber.com` → crear app → alcance de Ride Requests →
  copiar el **Client ID** (es público; el secret no va al cliente).

## 10. Correcciones al webhook (2026-12-10)

- **Pedido completo**: Uber notifica con un aviso corto (id + tienda), no con el
  pedido. Ahora, si la entrega viene firmada y no trae `cart`, se lee
  `GET /v1/eats/orders/{id}` antes de normalizar. Antes se habría creado una orden
  vacía.
- **Cancelaciones**: los eventos `cancel/deny/reject` se auditan y **no** crean
  orden.
- **autoAccept**: ya se ejecuta `POST /v1/eats/orders/{id}/accept` cuando la
  conexión lo tiene activo. Antes el campo existía pero nadie lo usaba. Sin
  `autoAccept`, el pedido se acepta desde Uber Eats Manager (Rabbitty todavía no
  tiene botón de aceptar).
- Un fallo al aceptar no revierte la orden local: se registra y responde 200 para
  que Uber no recree el pedido.

## 11. Cron

El mantenimiento corre en el único cron de Vercel (09:00 UTC). El bloque `crons`
de `telegram-miniapp/vercel.json` **no estaba commiteado**: 1,109 sesiones
expiradas seguían en la base y el chequeo de criterios nunca se ejecutó. Ahora va
versionado y el endpoint devuelve `beta` y `marketplace` en su respuesta.

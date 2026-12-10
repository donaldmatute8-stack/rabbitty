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

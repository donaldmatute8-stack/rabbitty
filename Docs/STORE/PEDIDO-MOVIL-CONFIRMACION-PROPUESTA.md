# Pedido móvil · propuesta de confirmación (sin ejecutar)

**Estado:** implementado en rama local (sin deploy). Ver §0.
**Fecha:** 2026-12-03
**Alcance:** flujo de pedido del Rabbitter desde `telegram-miniapp/src/app/affiliate/[id]/page.tsx`
hacia `POST /api/pos/checkout` y el POS.

---

## 0. Estado de implementación (2026-12-03, sin deploy)

Hecho:
- **Confirmación explícita** en la ficha del negocio: la tarjeta de pedido ya no tiene
  cuenta regresiva; muestra modo (aquí/mesa, llevar, domicilio), ítems, total, forma de
  pago y membresía activa, con “Confirmar pedido” / “Volver”.
- **Idempotencia de extremo a extremo**: el cliente manda `idempotencyKey`; el servidor
  deduplica por orden (`orders.idempotencyKey`, única) y, en la comanda abierta, por
  `order_events.idempotencyKey`. Reintentar no crea otra orden ni duplica platillos.
- **Carrito a salvo**: “Volver” regresa al carrito sin borrarlo; un error de red deja la
  confirmación abierta para reintentar con la misma clave.
- **Éxito persistente**: la tarjeta queda con el folio (#XXXXXX) y “Ver seguimiento”
  (abre el mismo `OrderTrackSheet` del home); ya no desaparece a los 2.8 s.
- **Aviso de membresía** antes de confirmar (solo lectura).

Pendiente:
- ETA prometida por el negocio dentro de la tarjeta de éxito (hoy se ve en seguimiento).
- Idempotencia para pedidos anónimos sin sesión (hoy no aplica: no hay clave de usuario).
- Pruebas automatizadas del endpoint (`/api/pos/checkout` es un route handler de Next).

---

## 1. Cómo funciona hoy (verificado en código)

| Paso | Qué pasa | Dónde |
|---|---|---|
| 1 | El Rabbitter arma el carrito en la ficha del negocio | `affiliate/[id]/page.tsx` |
| 2 | Al enviar, se crea una tarjeta inferior con **cuenta regresiva de 5 s**; puede cancelar o modificar | `handleSubmitOrder` (`page.tsx:568-628`) |
| 3 | A los 5 s se manda `POST /api/pos/checkout` **sin clave de idempotencia** | `dispatchPosOrder` (`page.tsx:510-552`) |
| 4 | El servidor crea la orden `PENDING_PAYMENT`, `channel=APP`, con `customerId` del token | `api/pos/checkout/route.ts:398-556` |
| 5 | El POS la ve en Operación y (desde este bloque) la vincula y la cobra sobre la misma orden | `pos.getActiveTabs`, `ensureCustomerTab`, `settleExistingItems` |
| 6 | Si el pago es CASH, el mensaje dice “Paga en caja para que la cocina arranque” | `dispatchPosOrder` |

Bien resuelto hoy: validación de horario/caja antes de enviar (`ordering.canOrder`), precios recalculados
en servidor, mesa por QR, vínculo al cliente por token y liquidación sin duplicar.

## 2. Dónde se genera confusión

1. **La cuenta regresiva de 5 s no es una confirmación.** El pedido “sale solo”. Si el Rabbitter se
   distrae, se envía; si toca cancelar, pierde el carrito (`setCart([])` en `cancelPendingPosOrder`).
2. **No hay resumen previo legible.** Modo (aquí/llevar/domicilio), mesa o dirección, total y forma de
   pago se eligen en hojas distintas y nunca se ven juntos antes de enviar.
3. **“Paga en caja para que la cocina arranque”** suena a que el pedido no cuenta hasta pagar. En la
   práctica el POS ya lo ve, pero el texto invita a dudar.
4. **Reintento = riesgo de duplicado.** No hay `idempotencyKey` ni guard de doble toque; un reintento
   por red lenta puede crear dos pedidos. El POS ahora puede vincular, pero elegirá uno de los dos.
5. **Después de enviar, el rastro dura 2.8 s** (`setSentOrder` + timeout). No queda una tarjeta
   persistente con número de pedido, etapa ni “listo en ~X min”.
6. **La membresía no aparece al pedir**, solo al pagar. Si el beneficio cubre parte del pedido, el
   Rabbitter se entera después.
7. **Sin estado de “enviando”.** El botón no se bloquea; el carrito solo se limpia cuando responde 2xx,
   pero no hay indicador de progreso ni reintento explícito con la misma clave.

## 3. Propuesta de flujo (3 pantallas, una decisión por pantalla)

### A. Antes de armar: modo y contexto (una sola vez)
- Segmented control fijo arriba: **Aquí · Para llevar · A domicilio**.
  - “Aquí” solo si hay mesa (QR) o el negocio permite mostrador.
  - “A domicilio” solo si la sucursal tiene entrega; si no, se oculta (nunca deshabilitado con
    explicación larga).
- Recordar el último modo por negocio (`localStorage` por `businessId`), no global.
- Si `ordering.canOrder = false`: banner claro **antes** del carrito, con horario y botón “Ver menú”.

### B. Confirmación explícita (reemplaza los 5 s)
Una hoja única con:

```
Pedido en 626 Café
─────────────────────────────
Aquí · Mesa 4            (o Para llevar / Domicilio: dirección)
2 × Café americano            $110.00
1 × Croissant                  $45.00
─────────────────────────────
Total                        $155.00
Pago: en caja al recoger
[ Confirmar pedido ]   [ Volver al carrito ]
```

- El botón principal **no** tiene cuenta regresiva: el pedido sale cuando el Rabbitter confirma.
- Debajo, texto pequeño: “La cocina lo recibe al confirmar. Pagas en caja y tus Bunz se acreditan al
  cobrar.” (quita la ambigüedad actual).
- Si hay membresía activa en ese negocio: una línea ámbar “Tienes Nido Familiar 626 · el equipo aplica
  tu beneficio al cobrar” (reutiliza `/api/pay/context` o el resumen de membresía ya construido).
- Si el pago es tarjeta/Bunz, el mismo bloque muestra “Pagar ahora $X” y el método, sin abrir otra hoja.

### C. Después de confirmar: tarjeta persistente
- “Pedido #A123 · Recibido” con etapa (Recibido → En preparación → Listo) y ETA si el negocio la fijó.
- Acciones: “Ver detalle”, “Pedir otra vez” (repite el carrito), “Cancelar” solo si la etapa lo permite.
- La tarjeta vive en la ficha del negocio y en el inicio hasta que el pedido se cierre; no 2.8 s.

## 4. Reglas técnicas (lo que evita duplicados y carritos perdidos)

1. **Idempotencia real.** Generar `idempotencyKey` (UUID) al abrir la confirmación y enviarla en el
   `POST`. El servidor debe deduplicar por `(customerId, idempotencyKey)` y devolver la orden existente
   con el mismo `orderId`. Hoy el endpoint no la usa.
2. **Nunca limpiar el carrito antes del 2xx.** En error de red: mantener carrito, mostrar “No pudimos
   enviar. Reintentar” con **la misma** clave.
3. **Bloquear doble toque** con estado `sending` y deshabilitar el botón; el guard de idempotencia es la
   red de seguridad, no el botón.
4. **Una sola fuente de verdad del total.** El total mostrado en la confirmación es el del servidor
   (revalidado en checkout); si cambia por precio o disponibilidad, se avisa antes de enviar.
5. **Mesa obligatoria cuando el modo es “Aquí”** si el negocio la exige; si no, “Mostrador” explícito.
6. **No crear pedidos desde la cuenta regresiva.** Eliminar el auto-envío o dejarlo solo como
   “deshacer” de 3 s **después** de confirmar, no antes.
7. **Estados canónicos** ya existentes (`PENDING_PAYMENT`, `PENDING`, `PAID`, `COMPLETED`) — la tarjeta
   persistente los lee de `getActiveTabs`/tracking; no inventar estados nuevos.

## 5. Textos propuestos (copys)

- Confirmación: “Revisa tu pedido” / botón “Confirmar pedido”.
- Pago en caja: “La cocina lo recibe ahora. Pagas en caja y tus Bunz se acreditan al cobrar.”
- Pago ahora: “Pagar $X ahora” (tarjeta/Bunz), con “o paga en caja” como enlace secundario.
- Enviando: “Enviando tu pedido…” (sin spinners dobles).
- Error: “No pudimos enviar tu pedido. Tu carrito sigue aquí.” + “Reintentar”.
- Éxito: “Pedido #A123 recibido. La cocina ya lo tiene.”

## 6. Criterios de aceptación

1. Un pedido enviado una vez produce **una** orden, aunque el usuario toque dos veces o la red falle.
2. El carrito nunca se pierde por un error de red.
3. Antes de enviar se ven modo, mesa/dirección, ítems, total y forma de pago en una sola pantalla.
4. Tras enviar queda una tarjeta persistente con número y etapa.
5. Si hay membresía, se menciona antes de confirmar (sin aplicarla desde la app).
6. Sin pedidos duplicados en el POS tras reintentos (verificable con la clave de idempotencia).

## 7. Orden de implementación y riesgo

| Fase | Cambio | Riesgo | Dónde |
|---|---|---|---|
| 1 | `idempotencyKey` en checkout + dedupe en servidor | Medio (toca creación de órdenes) | `api/pos/checkout/route.ts` |
| 2 | Pantalla de confirmación explícita (sin auto-envío) | Bajo (UI) | `affiliate/[id]/page.tsx` |
| 3 | Tarjeta persistente con etapa/ETA | Bajo (UI) | ficha + inicio |
| 4 | Línea de membresía antes de confirmar | Bajo (UI, reutiliza API) | ficha del negocio |

Fase 1 requiere pruebas de integración (mismo patrón que `pos.integration.test.ts`): dos POST con la
misma clave devuelven el mismo `orderId` y una sola orden. Las fases 2-4 son de interfaz.

**Fuera de alcance:** cambiar precios, comisiones, reglas de negocio de horarios, o el motor de pagos.

## 8. Lo que NO se toca

- `PENDING_PAYMENT` y el flujo POS de vinculación/liquidación ya corregido.
- El carrito y el catálogo.
- Las reglas de `ordering.canOrder` (solo se muestran antes).

# Rabbit Chair — Huecos funcionales conocidos

> Estado: **integración desplegable**, con estos pendientes documentados.
> Última revisión: 2026-11-25. No son bugs ocultos: están a la vista y con salida.

---

## 1. Cobro PREPAID en la app (RESUELTO 2026-11-25)

**Estado:** la app abre **Stripe Checkout** en la cuenta Connect del negocio; el
webhook `checkout.session.completed` marca el lugar como pagado y crea la orden
(`channel = RABBIT_CHAIR`). Si el negocio **no** tiene Stripe conectado, el
pago se hace en caja (mensaje explícito).

**Antes:** el cliente tomaba el lugar y el aporte se cobraba **solo en el POS**.

**Impacto:** quien espera “pagué desde el teléfono” no lo hizo todavía. El
negocio sí cobra (orden + pago reales), pero depende de caja.

**Salida:** integrar Stripe en la app (payment intent + webhook) y marcar el
lugar `PAID` cuando el pago se confirme. Hasta entonces, mantener
`chargeMode = POSTPAID` o avisar “se cobra en el local”.

**Dónde:** `packages/api/src/services/rabbitChair.ts` (`checkoutSandbox` está
bloqueado por `RABBIT_CHAIR_PAYMENTS`); `telegram-miniapp/src/app/rabbit-chair`.

---

## 2. Invitación de la fila (RESUELTO 2026-11-25)

**Estado:** cron de GitHub Actions cada 5 minutos
(`/api/cron/rabbit-chair-waitlist`) invita al primero de cada activación LIVE con
lugar libre. El POS sigue invitando como respaldo.

**Antes:** la fila avanzaba solo si un POS consultaba `rabbitChair.active`.

**Impacto:** en un local sin caja abierta, el invitado no recibe el push.

**Salida:** cron cada minuto que llame `inviteNextWaiter` por activación `LIVE`
con lugares libres. No cambia el modelo.

**Dónde:** `inviteNextWaiter` en `services/rabbitChair.ts`; hoy se invoca desde
`rabbitChair.active` en el router.

---

## 3. Agotada derivada (RESUELTO 2026-11-25)

**Estado:** la activación **sigue `LIVE`**; el POS y la app derivan
`soldOut` cuando no queda ningún lugar `FREE`. `getActiveActivation` y la ruta
pública también aceptan `SOLD_OUT` legado para no perder el tablero. Ya no se
persiste `SOLD_OUT` desde el checkout.

**Histórico — qué pasaba:** cuando se ocupa el último lugar, la activación sigue `LIVE`. La UI
usa “lugares libres = 0”.

**Impacto:** **no es solo semántico.** La app (`/api/rabbit-chair`) y el POS
(`getActiveActivation`) leen **solo `LIVE`**. Si se marca `SOLD_OUT` sin tocar
esas lecturas, el cliente deja de ver la experiencia y el POS pierde el tablero
en plena operación (no puede sentar ni servir a quien ya pagó). Además, al
liberarse un lugar por expiración del hold, la activación quedaría `SOLD_OUT`
para siempre.

**Salida aplicada:** **A1** — derivar “agotada” en lectura, sin tocar el estado
(ver Fase A del plan). La opción A2 (persistir el estado) quedó descartada.

---

## 4. Cobro en el POS (RESUELTO 2026-11-25)

**Estado:** modal `ChargeSlotModal` con monto editable, atajos, método
**tarjeta/efectivo** (efectivo deshabilitado si `cardOnly`) y desglose
Subtotal / IVA 16% / Total. El renglón de la orden ya guarda
`taxRate/taxAmount`. `cardOnly` se puede **cambiar después** desde la lista de
activaciones (borrador o abierta), sin consumir otro crédito.

**Histórico — qué pasaba:** el botón “Cobrar aporte” pide el monto con `window.prompt` y manda
`CARD`. Si el negocio permite efectivo (`cardOnly = false`), la UI no lo ofrece.

**Impacto:** funciona, pero es deuda de UX y limita el efectivo.

**Salida:** modal de cobro con monto + método, respetando `cardOnly`.

---

## 5. Multi-sucursal (RESUELTO 2026-11-25)

**Estado:** la ruta pública acepta `branchId` y devuelve `activations[]`; el
drop y la invitación enlazan con `&branch=`; la app muestra un **selector** si
hay más de una silla abierta. Sin `branch`, se mantiene la compatibilidad
(primera activación). El radio de proximidad se configuró en la creación
(audiencia de la Fase F).

**Histórico — qué pasaba:** la app busca la primera activación `LIVE` del negocio. Si dos
sucursales abren al mismo tiempo, el cliente no elige.

**Impacto:** ambiguo para el cliente; el POS de cada sucursal opera su propia
activación sin problema.

**Salida aplicada:** parámetro `branch` en el enlace + selector en la app. La
proximidad por ubicación quedó como mejora futura.

---

## 6. Placeholder fuera del selector (RESUELTO 2026-11-25)

**Estado:** “La Silla” (categoría Rabbit Chair, inactiva) ya **no aparece en el
selector** de productos; sigue en el reporte al filtrar canal `RABBIT_CHAIR`.

**Histórico — qué pasaba:** el cobro crea el ítem “La Silla” (categoría “Rabbit Chair”,
inactiva) para que la orden tenga renglón.

**Impacto:** aparece en el desglose de productos de reportes. No entra al menú
del POS (está inactivo).

**Salida:** si molesta, excluirlo de reportes por `channel = RABBIT_CHAIR`.

---

## 7. Audiencias propias (MEJORADO 2026-11-25)

**Límite:** máximo **1 aviso masivo por negocio cada 24 h** (configurable en
`restaurants.rabbitChairMassDailyLimit`, `0` = sin límite) y tope de
**100 destinatarios** por defecto (`rabbitChairMassRecipientCap`). God ya tiene
`broadcastPolicy` (lectura) y `setBroadcastPolicy` (ajuste) en el router; la UI
de God llega con los planes. Las audiencias dirigidas (fila, miembros, radio)
no consumen el límite.

**Estado:** el lanzamiento permite elegir audiencia: **presencia reciente**,
**radio / proximidad** (Rabbitters con presencia en negocios dentro del radio
del local), **lista de espera**, **miembros activos** o **todos con push**
(masivo, con confirmación y tope 100). Si la audiencia elegida está vacía, no
cae en un masivo: pide elegir otra. El radio se define al crear la activación
(default 1 000 m; la ubicación sale de la sucursal o del negocio). Queda
pendiente solo ampliar el tope del masivo.

**Histórico — qué pasaba:** si no había presencia reciente, el lanzamiento
exigía confirmación y mandaba a lo mucho 100 Rabbitters con push.

**Impacto:** un local sin historial de presencia no “llena” solo con el aviso.

**Salida:** construir audiencias propias (lista de espera, miembros, radio).

---

## 8. Cobro en efectivo (RESUELTO 2026-11-25)

**Estado:** la app cobra con Stripe y el POS ofrece efectivo cuando la
activación lo permite. `cardOnly` ahora es configurable al crear la activación
(checkbox “Solo tarjeta”), con default `true`; el backend lo vuelve a validar.

---

## 9. Historial de créditos (RESUELTO 2026-11-25)

**Estado:** Marketing → Créditos muestra la tabla de grants (otorgado, total,
usados, restantes, vence, origen) y **en qué activación** se usó cada crédito.

**Histórico — qué pasaba:** el panel muestra créditos restantes, no el historial de grants ni
quién los otorgó (sí queda en `auditEntries`).

**Salida:** lista de grants con fecha, origen y vencimiento.

---

## 10. Reporte propio de La Silla (RESUELTO 2026-11-25)

**Estado:** `/reports/rabbit-chair` con rango de fechas, alcance
sucursal/negocio, KPIs (ocupación, ingreso, **costo de staff extra**, **margen
neto**, aporte promedio, servicio, fila) y **CSV**. Enlazado desde Reportes,
Marketing y el reporte por producto.

El costo del empleado extra (bartender/barista) se **congela al crear** la
activación (`staffMinutes × hourlyRate`) y se prorratea por lugar vendido en el
reporte por producto, para que el renglón “La Silla” deje de tener costo 0
cuando hay staff asignado.

**Histórico — qué pasaba:** las ventas entran a caja/reportes normales con
`channel = RABBIT_CHAIR`, pero no hay un reporte “La Silla” (ocupación, aporte
promedio, tiempo de servicio).

**Salida:** vista en Reportes filtrando por canal.

---

## Cómo probar hoy (sin los pendientes)

1. Marketing → Rabbit Chair → **Activar**.
2. Crear activación (626 tiene **10 créditos**).
3. **Sortear** o **Lanzar ahora**.
4. En la app: tomar lugar → configurar → pase.
5. En el POS: sentar → servido → **cobrar aporte** (modal: tarjeta o efectivo si
   la activación lo permite) → cerrar.
6. Reportes → **Reporte La Silla** para ocupación, ingreso, servicio y fila.

---

# Plan de cierre — los 7 huecos restantes

> Documento de trabajo. Última revisión: 2026-11-25.
> **Estado: EJECUTADO en código (sin deploy).** Decisiones aplicadas: A1
> derivada, efectivo en POS, enlace `branch` + selector, reporte propio y
> audiencias propias (Fase F). Pendiente únicamente la autorización de deploy.

## Principios del cierre

1. **Cero migraciones.** Todos los huecos se cierran con lectura, UI o
   validaciones sobre el esquema actual (`0033`, `0034`, `0035`, core `0025`).
2. **El dinero no se toca dos veces.** Cualquier cambio en cobro conserva
   idempotencia (`for update`, `alreadyPaid`, `paymentRef` único) y sigue
   creando **una orden real** por lugar.
3. **La operación no se cae.** El POS debe seguir viendo y operando la
   activación aunque esté llena o agotada.
4. **Un lote, un commit, un deploy.** Nada se mezcla con hotfix ni con docs.
5. **Aditivo.** No se renombran contratos existentes; se agregan campos y
   pantallas. La app y el POS viejos siguen funcionando.

## Resumen

| Fase | Huecos | Esfuerzo | Riesgo | Migración | Bloquea |
|---|---|---|---|---|---|
| **A** Agotada real | 3 | 1.5 h | Medio (lecturas) | No | C |
| **B** Cobro en POS | 4 + 8 | 2 h | **Alto** (dinero/IVA) | No | — |
| **C** Multi-sucursal | 5 | 2.5 h | Medio (API pública) | No | — |
| **D** Reportes | 6 + 10 | 3.5 h | Bajo | No | — |
| **E** Historial de créditos | 9 | 1.5 h | Bajo | No | — |
| **F** Audiencias propias | 7 (resto) | 2 h | Bajo | No | — |

Total: **~11 h de desarrollo + verificación**. El orden recomendado es
**B → E → A → D1 → C → D2 → F**.

---

## Fase A — `SOLD_OUT` sin romper la app ni el POS (hueco 3)

### Diagnóstico

Hoy **nadie lo marca en producción**: `checkoutSandbox` lo hace, pero está
apagado por `RABBIT_CHAIR_PAYMENTS`; el camino real (webhook Stripe →
`markSlotPaidFromStripe` y cobro en POS → `checkoutSlotAtPos`) **no** cambia el
estado de la activación. Y si se marcara sin más:

- `getActiveActivation()` filtra `status = 'LIVE'` → el **POS pierde el
  tablero** en cuanto se llena.
- `/api/rabbit-chair` (público) filtra `LIVE` → la app **deja de mostrar** la
  experiencia y no puede ofrecer la fila.
- `claimSlot()` rechaza todo lo que no sea `LIVE` → tras una expiración de hold
  no se puede volver a tomar el lugar si quedó `SOLD_OUT`.
- El índice único `rabbitChairActivations_live_branch_uidx` solo cubre `LIVE`:
  con `SOLD_OUT` persistido se podrían abrir **dos** activaciones vivas en la
  misma sucursal.

Por eso el doc anterior decía “solo semántico”: era incorrecto.

### Opción A1 (recomendada) — “agotada” derivada, sin cambiar el estado

- La activación **sigue `LIVE`**. `soldOut` se calcula como
  `slots.every(s => s.status !== "FREE")`.
- `rabbitChair.active` devuelve `soldOut`; el POS muestra badge **AGOTADA** y
  mantiene sentar/servir/cobrar.
- `/api/rabbit-chair` devuelve `soldOut` y `freeSlots = 0`; la app muestra
  **“Agotada · únete a la fila”** en lugar de “no hay experiencia”.
- `joinWaitlist` ya acepta `LIVE`; no cambia nada.
- Se elimina el `update → SOLD_OUT` de `checkoutSandbox` (deja de persistirse).

**Archivos:** `packages/api/src/services/rabbitChair.ts` (quitar update),
`packages/api/src/routers/rabbitChair.ts` (`active`), `telegram-miniapp/src/app/api/rabbit-chair/route.ts`,
`telegram-miniapp/src/app/rabbit-chair/page.tsx`, `apps/admin/src/app/(pos)/pos/rabbit-chair/page.tsx`.

**Ventaja:** cero riesgo de estado inconsistente, cero migración, la fila sigue
funcionando. **Desventaja:** `SOLD_OUT` queda como valor histórico sin uso (se
puede retirar del comentario del schema en una limpieza futura).

### Opción A2 — `SOLD_OUT` persistido de verdad

Requiere, en el mismo commit:

1. `getActiveActivation` acepta `LIVE` **y** `SOLD_OUT`.
2. Ruta pública acepta ambos y expone `soldOut`.
3. `claimSlot` acepta `SOLD_OUT` **solo si** hay un `FREE` (reapertura
   transaccional a `LIVE`).
4. `expireStale` y la liberación de lugar devuelven la activación a `LIVE`.
5. `inviteNextWaiter`/cron aceptan `SOLD_OUT`.
6. Migración para ampliar el índice único a `('LIVE','SOLD_OUT')`.

**Ventaja:** estado explícito y consultable. **Desventaja:** 6 puntos
coordinados, migración y riesgo de dejar la activación “congelada”. No compensa
hoy.

### Criterio de aceptación (A1)

- Último lugar tomado → POS muestra **Agotada** y sigue operando a los sentados.
- App muestra la activación agotada **con botón de fila** (no pantalla vacía).
- Se libera un hold vencido → vuelve a aparecer “lugares disponibles”.
- Cerrar la activación sigue dejando `DONE` y el POS sin tablero.

---

## Fase B — Cobro en POS con modal (huecos 4 + 8)

### Qué se construye

- **Modal** `ChargeSlotModal.tsx` en `apps/admin/src/app/(pos)/pos/rabbit-chair/`:
  - monto editable, prefilled con `minContributionCents`;
  - atajos `+$50`, `+$100`, “mínimo”;
  - selector **Tarjeta / Efectivo**, con efectivo **deshabilitado** y nota
    “Esta experiencia es solo con tarjeta” cuando `activation.cardOnly`;
  - desglose en vivo: **Subtotal / IVA 16% / Total** (el aporte ya incluye IVA);
  - validación de mínimo y de monto > 0;
  - botón bloqueado mientras `checkout.isPending` (anti doble cobro).
- **POS page**: reemplazar `window.prompt` por el modal; mostrar método y
  referencia en el ticket del lugar.
- **IVA por renglón**: `checkoutSlotAtPos` debe escribir
  `taxRate: 0.16` y `taxAmount` en `orderItems`, igual que
  `markSlotPaidFromStripe`. Hoy el POS deja esos campos nulos y el reporte cae
  al fallback del negocio; con la columna `0035` ya existe, se captura el dato
  real por línea.
- **`cardOnly` en la UI**: `active` ya devuelve la activación completa; se usa
  el campo tal cual (no se agrega nada al contrato).

### Archivos

- `apps/admin/src/app/(pos)/pos/rabbit-chair/page.tsx` (usar modal).
- `apps/admin/src/app/(pos)/pos/rabbit-chair/ChargeSlotModal.tsx` (nuevo).
- `packages/api/src/services/rabbitChair.ts` (`checkoutSlotAtPos`: `taxRate`,
  `taxAmount`).
- `packages/api/src/test/*` (test de IVA por línea y de `cardOnly`).

### Riesgo y mitigación

**Alto** porque toca el camino de dinero. Mitigación: no cambiar firmas ni
estados; solo agregar dos columnas al insert y sustituir el prompt por UI. El
test de arquitectura de escritura de órdenes ya tiene baseline (`rabbitChair: 4`).

### Criterio de aceptación

- Cobrar en efectivo funciona **solo** si `cardOnly = false`; con `true` el
  botón está deshabilitado y el backend sigue rechazando (defensa en profundidad).
- El renglón de la orden tiene `taxRate = 0.16` y `taxAmount` distinto de cero.
- Doble clic no genera dos órdenes.
- Caja y reporte por producto muestran el mismo total e IVA.

---

## Fase C — Dos sucursales con La Silla abierta (hueco 5)

### Qué se construye

1. **API pública** (`/api/rabbit-chair`):
   - acepta `branchId` opcional;
   - si viene, responde esa sucursal;
   - si no viene, devuelve **la lista** de activaciones `LIVE` del negocio
     (`activationId`, `branchId`, `branchName`, `freeSlots`, `soldOut`) además
     de la primera como compatibilidad.
2. **App** (`/rabbit-chair`):
   - lee `branch` de la URL;
   - si hay una sola activación, entra directo (comportamiento actual);
   - si hay varias y no hay `branch`, muestra **selector de sucursal**;
   - `claim`, `waitlist`, `slot` y `checkout` mandan `branchId`/`activationId`
     ya resueltos.
3. **Enlaces del drop e invitación**: incluir `&branch=<branchId>` (el cambio
   ya se había redactado y se revirtió; se reaplica).
4. **Proximidad (opcional, no en este lote):** usar `radiusMeters` y la última
   presencia para preseleccionar sucursal. Requiere endpoint de presencia y
   permiso de ubicación; se deja para después.

### Archivos

- `telegram-miniapp/src/app/api/rabbit-chair/route.ts` (lista + `branchId`).
- `telegram-miniapp/src/app/rabbit-chair/page.tsx` (selector y param).
- `packages/api/src/routers/rabbitChair.ts` (`launch` e `invite` con `branchId`).
- `packages/api/src/services/rabbitChairDrop.ts` (ruta con `branch`).

### Riesgo

**Medio**: cambia una ruta pública. Mitigación: mantener la forma actual
(`activation`, `freeSlots`, `enabled`) y **agregar** `activations[]`; la app
vieja sigue leyendo lo de siempre.

### Criterio de aceptación

- Dos sucursales `LIVE` a la vez → la app pide elegir; el enlace con `branch`
  entra directo a la correcta.
- El POS de cada sucursal sigue viendo solo su activación.
- Push de drop y de fila abren la sucursal correcta.
- Con una sola sucursal no aparece ningún paso extra.

---

## Fase D — Reportes (huecos 6 + 10)

### D1 · Placeholder fuera del selector (hueco 6)

- `analytics.listReportProducts` excluye los ítems de la categoría
  **“Rabbit Chair”** (el placeholder “La Silla”, inactivo) del **selector** de
  productos, pero **no** del reporte: al filtrar `channel = RABBIT_CHAIR` el
  renglón sigue apareciendo con su ingreso e IVA.
- Alternativa si se prefiere conservarlo: dejarlo y renombrarlo
  “La Silla (aporte)”; no requiere código.
- **Archivo:** `packages/api/src/routers/analytics.ts` + selector en
  `apps/admin/src/app/(dashboard)/reports/products/page.tsx`.

### D2 · Reporte propio de La Silla (hueco 10)

- Nueva página **`/reports/rabbit-chair`** (no duplicar: enlace desde
  Reportes, Marketing y el reporte por producto).
- Reusa `rabbitChair.metrics` **extendido**:
  - `scope: branch | business` (mismo patrón que `getProductReport`);
  - `from` / `to` ya existen;
  - KPIs: activaciones, lugares vendidos, ocupación %, ingreso, aporte
    promedio, tiempo promedio de servicio, fila (esperando / convertidos),
    conversión de fila;
  - tabla por activación: fecha, estado, cupo, vendidos, ingreso, aporte
    promedio, servicio promedio, fila;
  - **CSV** con las mismas columnas.
- **Conciliación**: el ingreso debe cuadrar con
  `getProductReport({ channel: "RABBIT_CHAIR" })`; se documenta en la página
  (“misma fuente: órdenes con canal RABBIT_CHAIR”).
- **Costos**: el aporte no tiene COGS; el margen del reporte por producto será
  igual al ingreso salvo que se cargue `menuItems.cost` al placeholder. Se deja
  explícito para contabilidad.
- **Archivos:** `packages/api/src/routers/rabbitChair.ts` (`metrics` con
  `scope`), `apps/admin/src/app/(dashboard)/reports/rabbit-chair/page.tsx`
  (nuevo), `apps/admin/src/app/(dashboard)/reports/page.tsx` (tarjeta),
  `apps/admin/src/app/(dashboard)/marketing/rabbit-chair/page.tsx` (enlace).

### Criterio de aceptación

- La página abre sin datos (626 aún sin activaciones) sin errores.
- Con una activación de prueba: ocupación, ingreso y aporte promedio coinciden
  con la tabla de Marketing.
- El CSV descarga con las mismas cifras.
- “La Silla” no aparece en el selector de productos, pero sí en el reporte
  cuando se filtra por canal.

---

## Fase E — Historial de créditos (hueco 9)

- `grantSummary` ya devuelve `grants`; falta **quién y en qué se usó**.
- Nuevo procedimiento `rabbitChair.grants` (admin) que devuelve los grants del
  negocio con:
  - fecha de otorgamiento, créditos totales/usados/restantes, vencimiento,
    revocado, `requestId` (solicitud de la landing) y `createdBy`;
  - usos (`rabbitChairGrantUses`) con nombre y fecha de la activación.
- UI en Marketing → tarjeta **Créditos** con tabla: *Fecha · Créditos · Usados ·
  Restantes · Vence · Origen · Activación*. Estado vacío: “Rabbitty otorga
  créditos por hito”.
- Sin migración: ambas tablas existen.
- **Archivos:** `packages/api/src/routers/rabbitChair.ts`,
  `apps/admin/src/app/(dashboard)/marketing/rabbit-chair/page.tsx`.

### Criterio de aceptación

- 626 muestra **10 créditos** con vencimiento **2027-02-23**.
- Al lanzar una activación, aparece un uso con su nombre y el restante baja a 9.
- Al cancelar un borrador, el uso desaparece y el restante vuelve a 10.

---

## Fase F — Audiencias propias (EJECUTADO 2026-11-25)

- El drop conserva presencia reciente (60 días) como opción por defecto.
- Se agregó el selector de audiencia en el lanzamiento:
  - **Presencia** (por defecto);
  - **Fila** histórica de La Silla del negocio;
  - **Miembros** del negocio (membresía `ACTIVE`, vigente y no revocada);
  - **Todos con push** (masivo, con confirmación y tope 100).
- `launch` acepta `audience: "PRESENCE" | "WAITLIST" | "MEMBERS" | "ALL"`
  manteniendo `allowBroadcast` para el caso masivo. Si WAITLIST o MEMBERS están
  vacías, **no** cae en masivo: pide elegir otra audiencia.
- Queda pendiente: audiencia por **radio/proximidad** y ampliar el tope del
  masivo.
- **Archivos:** `packages/api/src/routers/rabbitChair.ts` (audiencia),
  `apps/admin/src/app/(dashboard)/marketing/rabbit-chair/page.tsx` (selector).
- **Criterio:** el drop a “Miembros” no incluye usuarios sin membresía activa;
  el conteo mostrado antes de lanzar coincide con los push enviados.

---

## Orden y lotes de entrega

| Lote | Contenido | Por qué primero | Deploy |
|---|---|---|---|
| **1** | Fase B (cobro POS + IVA) | Es dinero y UX de piso; independiente | Sí, solo |
| **2** | Fase E (historial de créditos) | Solo lectura + UI, riesgo mínimo | Sí, solo |
| **3** | Fase A (agotada derivada) | Evita romper POS/app; base para C | Sí, solo |
| **4** | Fase D1 (selector) | Una función, sin riesgo | Con el 3 si se autoriza |
| **5** | Fase C (multi-sucursal) | Depende de A; toca API pública | Sí, solo |
| **6** | Fase D2 (reporte propio) | Solo lectura; cierra el paquete | Sí, solo |
| **7** | Fase F (audiencias) — ejecutada | Selector presencia/fila/miembros/todos | Pendiente de deploy |

Cada lote: `tsc --noEmit` en los 3 paquetes, `npm test` (277+ en verde),
`next build` de admin y app, y **deploy únicamente con autorización explícita**.

## Criterios globales de aceptación

- **0 migraciones** y 0 cambios de contrato incompatibles.
- POS: activación llena/agotada sigue operativa; cobro tarjeta y efectivo
  (cuando aplica) sin doble orden.
- App: tomar lugar, pagar con Stripe, pase y fila siguen funcionando; con dos
  sucursales el cliente elige.
- Reportes: ingreso de La Silla cuadra entre Marketing, reporte propio y
  reporte por producto con canal `RABBIT_CHAIR`; IVA por renglón capturado.
- Créditos: 626 con 10 vigentes; usos y devoluciones visibles.
- Webhook Stripe y cron de fila sin cambios de comportamiento.
- Nada se despliega sin “dale”.

## Decisiones abiertas (se necesitan antes de ejecutar)

1. **Agotada:** ¿`A1` derivada (recomendada, sin estado nuevo) o `A2`
   persistida con migración y 6 cambios coordinados?
2. **Efectivo en el POS:** ¿ofrecerlo cuando `cardOnly = false`
   (recomendado) o mantener todo con tarjeta y ocultar el método?
3. **Multi-sucursal:** ¿enlace con `branch` + selector en la app
   (recomendado), solo enlace, o además proximidad por ubicación?
4. **Reporte de La Silla:** ¿página propia `/reports/rabbit-chair`
   (recomendada) o pestaña dentro de Reportes existentes?

---

## Nota operativa — push del anuncio (2026-11-25)

Diagnóstico de producción tras el anuncio a afiliados:

- Ka13 y 626 Café: APNs **aceptó** el push (`PROVIDER_ACCEPTED`); el in-app se
  insertó. Si no se vio como banner, fue entrega silenciosa/Focus, permiso del
  dispositivo o app en primer plano, no un fallo del worker.
- Bull Box: **no tiene device tokens activos**, por eso el outbox terminó
  `FAILED` tras 4 intentos. No hay a quién empujar hasta que registre un device.
- El aviso salió alrededor de las 03:42 (hora local), horario típico de resumen
  de notificaciones. Los avisos de La Silla ahora se envían con
  **`priority: "high"`** (time-sensitive) para atravesar Focus, con degradación
  silenciosa si la app no tiene el entitlement.
- Se agregó margen entre el hero de Notificaciones y la primera tarjeta.
- **Cron confiable (Railway):** GitHub Actions no disparaba los schedules de
  outbox/fila con puntualidad. Se creó la función `rabbitty-cron-5m` en Railway
  (cada 5 min) que drena `notifications-worker` y llama
  `rabbit-chair-waitlist`; verificado con respuesta 200 de ambos. Los workflows
  de GitHub quedan como respaldo.

**404 corregido (2026-11-25):** el aviso apuntaba a `/marketing/rabbit-chair`, que
solo existe en el admin web. Ahora:

- el push/in-app enlaza a `/rabbit-chair?business=<businessId>` (página válida
  en la app);
- la app traduce rutas legadas `/marketing/rabbit-chair` para no dar 404;
- se reescribieron las **6 notificaciones existentes** con la ruta válida de su
  negocio (sin tocar el resto del contenido);
- los reintentos del outbox ya **no duplican** la campana in-app (Bull Box tenía
  4 por no tener device tokens).

## Planes de tenant (propuesta, no activa)

El catálogo de planes (Starter, Growth, Pro, Enterprise) está **definido pero
sin activar**. Se muestra en **God → Rabbit Chair** con badge “Coming soon” y el
botón de aplicar plan deshabilitado. Detalle, límites y pasos de activación:
`Docs/CONCEPTOS/RABBIT-CHAIR-PLANES.md` (local). Hoy todos los negocios siguen
en **1 masivo/día y 100 destinatarios**.

## Descartado a propósito (no se implementa)

- **Telegram / aprobación por bot:** descartado; la aprobación es en app/panel.
- **Precio o compra de créditos:** el acceso es por hito, asignación manual.
- **Bunz como pago del aporte:** los créditos no son Bunz y el aporte se cobra
  en dinero real (Stripe o caja).
- **Sincronización en tiempo real con WebSockets:** el polling de 5 s del POS y
  de la app es suficiente para este volumen; no se agrega infraestructura.

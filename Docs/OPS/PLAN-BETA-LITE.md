# Plan Beta · Afiliados LITE y Rabbititters nuevos

> Documento de seguimiento y ejecución. Creado: 2026-12-09.
> Deuda y pendientes: `Docs/OPS/DEUDA-ACTIVA.md` (D1–D6, L1–L6, F1–F8).
> Regla: nada se despliega ni se sube a GitHub sin autorización explícita en el turno.

## 1. Propósito

Abrir una beta controlada de Rabbitty para captar **afiliados LITE** (negocios
que solo usan puntos/Bunz, sin POS ni panel administrativo) y **Rabbititters
nuevos**, sin duplicar lo que ya existe, sin romper la operación de 626 y con
seguridad, eficiencia y cero fricción de ingreso.

## 2. Principios de ejecución

1. **Analizar antes de escribir**: inventario de lo existente y punto de
   reutilización por cada cambio.
2. **No duplicar**: extender `scan`, `offers`, `campaigns/redemption`,
   `mobileAdmin`, `api/apply`, `legal` y `core` antes de crear nada nuevo.
3. **No romper**: cambios aditivos, flag por entorno o por modelo, respaldo
   cuando el camino nuevo pueda fallar, rollback en un commit.
4. **Seguridad primero**: autoridad en servidor, identidad verificada,
   idempotencia, límites, auditoría y sin PII en logs.
5. **Eficiencia**: reutilizar consultas y endpoints; evitar N+1; `no-store`
   solo donde hace falta; nada de sondeos nuevos.
6. **Cero fricción**: el afiliado entra con lo que ya tiene (OTP/Telegram), en
   pocos pasos, con progreso guardado.
7. **UX explícita**: una acción principal por pantalla, estados vacíos con
   salida, mensajes que dicen qué hacer.

## 3. Inventario de lo existente (verificado)

### Ingreso y cuentas

- Alta de negocio: `/negocios` → `POST /api/apply` (`source: web_onboarding`).
  **Ya persiste** (si `CORE_DATABASE_URL` está configurada): crea el usuario
  AFFILIATE si no existe, el negocio en `PENDING` con `verificationData`
  completo y los topes piloto de Bunz; además notifica por Telegram y email.
  Si no hay DB, cae a solo notificación. La aprobación es manual en
  God → Tenants (`admin.approveOwnedBusiness`).
- Alta de Rabbitter: OTP (email/SMS/Telegram) y Telegram WebApp; sesión Bearer
  persistente. Rate limit: 20/IP/15 min y 1 reenvío por correo.
- 2FA Admin/Afiliado: gate opt-in (`ADMIN_2FA_ENFORCE`), cookie firmada por
  usuario; God Admin con gate propio.
- Legal: `@rabbitty/legal`, `/legal`, `/privacy`, `/support`; consentimientos
  por modelo (`POS`/`LITE`).

### Afiliado LITE

- Modelo `participationModel` con guardas: POS bloqueado, mapa por horario,
  consentimientos propios.
- Portal `/business`: panel, **escáner con `mint` (dar Bunz), `charge` (cobrar
  Bunz) y `redeem` (validar canje)**, ofertas/stock, clientes, configuración.
- Ofertas: `POST /api/business/offers`; canje: `POST /api/business/campaigns/redemption`
  con idempotencia, presupuesto y auditoría.
- Admin móvil `/m`: para LITE, inicio, catálogo, clientes, reportes y
  configuración.
- Capacidad Bunz: `merchantCapacityAccounts`, gestionada desde God;
  `checkOperation` decide emisión/redención.

### Infraestructura ya resuelta

- Canal interno (`reads`/`commands`) con secreto e identidad verificada.
- Lecturas migradas al gateway; escrituras de pedidos/pagos con comandos.
- Health con probes de core/restaurante; smoke de producción.

## 4. Brechas y prioridad

Referencia a `DEUDA-ACTIVA.md`. Prioridad para beta:

| Orden | ID | Brecha | Impacto |
|---|---|---|---|
| 1 | F1 | Alta LITE self-service (hoy solo God cambia el modelo) | Sin esto, cada LITE requiere intervención manual |
| 2 | F4 | Capacidad Bunz inicial para emitir | Sin esto, el afiliado no puede acreditar el primer punto |
| 3 | F2 | Portal no disponible en app nativa | Un afiliado solo-móvil no puede operar |
| 4 | F3 | Navegación POS-céntrica | Fricción y confusión en el portal |
| 5 | F6 | Canjes sin historial | El afiliado no ve lo que validó |
| 6 | F5 | Reportes LITE vacíos | No hay razón para volver |
| 7 | F7 | Sin autoservicio ni sellos | Limita el valor percibido |
| 8 | F8 | Ofertas complejas | Fricción al crear la primera promoción |

## 5. Fases (por orden, con criterios de aceptación)

### Fase 0 — Verificación (sin código)

Objetivo: confirmar que la base funciona con usuarios reales.

- **D1**: pedido real en 626 (Poncho), efectivo, totales.
- **L2**: alta real de un afiliado (solicitud → aprobación → ficha).
- **L3**: alta real de un Rabbitter (OTP/Telegram → primer movimiento).
- **L4**: versión legal vigente y aceptación registrada.
- **L5**: borrar `TEMPORARY_TOKEN`; revisar rate limits y sesiones.

Aceptación: cuatro evidencias (captura o dato) y una lista de fricciones
concretas encontradas.

Riesgo: bajo. No escribe código. Rollback: n/a.

### Fase 1 — Ingreso LITE sin fricción (F1 + F4)

Objetivo: que un negocio LITE entre y acredite su primer punto sin intervención.

- Añadir `participationModel` (POS/LITE) al alta y al `INSERT` de
  `ownedBusinesses` (hoy cae en el default POS). El formulario lo pregunta; si
  no viene, se conserva POS.
- Mostrar y respetar el modelo en la aprobación de God (ya lista `PENDING` y
  permite aprobar/rechazar; solo falta que el modelo viaje y se vea).
- Capacidad: **reutilizar** `resolveCapacity` y los topes piloto que ya se
  crean; añadir “solicitar más capacidad” después.
- No se crea tabla de solicitudes: el negocio `PENDING` **es** la solicitud.
- Capacidad: `merchantCapacityAccounts` con tope inicial y auditoría; nunca
  autoaprobar capacidad alta.
- Flag: `LITE_ONBOARDING=1` (o equivalente) para revertir sin desplegar.
- Consentimientos: usar los documentos LITE existentes.

Aceptación:
- Un negocio nuevo completa el formulario y queda aprobado como LITE.
- Acredita un punto de prueba y el asiento queda con su capacidad descontada.
- Si falla la capacidad, el alta no se completa a medias (transacción).
- Un Rabbitter ve el negocio en el feed con su horario.

Seguridad: propiedad por `ownerId`, rate limit en el formulario, validación
Zod, aprobación solo por rol autorizado, sin autoaprobación de capacidad.
Eficiencia: una transacción, sin consultas por fila.
UX: 3 pasos, progreso guardado, mensaje claro de “en revisión”.
Rollback: apagar el flag; el flujo anterior sigue intacto.

### Fase 2 — Operación desde el teléfono (F2 + F3 + F6)

Objetivo: que el afiliado LITE opere desde su teléfono, sin POS.

- Portal LITE accesible en app nativa o PWA (hoy `business/layout.tsx` redirige
  a `/` en nativo). Opción recomendada: ruta `/business` habilitada por modelo,
  no un portal nuevo.
- Navegación por modelo: “Puntos y canjes” en lugar de “Escáner (Caja)”;
  ocultar “Ofertas · Stock” avanzado.
- Historial de canjes del negocio (reutilizar `campaignRedemptions`).
- `/m` suma el módulo de puntos para LITE.

Aceptación:
- Desde el teléfono: acreditar punto, validar canje y ver el historial en menos
  de 2 minutos, sin web de escritorio.
- Un POS sigue viendo su portal exactamente igual (regresión cero).

Seguridad: sesión y rol; el historial solo del negocio; sin exponer datos de
otros tenants.
UX: una acción principal por pantalla; estados vacíos con “haz esto ahora”.

### Fase 3 — Medición y retención (F5 + F7)

Objetivo: dar razón al afiliado para volver.

- Reportes LITE: puntos emitidos, canjes, clientes nuevos, recurrencia, costo
  en Bunz y ROI estimado.
- Tarjetas de sellos (visitas) además del cashback; límite por día.
- Campañas a inactivos/cumpleaños con la audiencia existente.

Aceptación: el afiliado ve sus números del día y puede lanzar una campaña sin
soporte.

### Fase 4 — Autoservicio e integraciones (F7 + F8)

- QR del negocio para que el cliente acumule sin que el staff escanee
  (antiduplicado por tiempo/proximidad).
- Plantilla simple de oferta (“punto por compra”).
- Integración con el sistema propio del afiliado (API o ticket/OCR).

Aceptación: un cliente acumula sin intervención del staff y el asiento es
idempotente.

### Fase 5 — Lanzamiento beta (L1–L6 + D3/D4)

- Checklist de lanzamiento, monitoreo y soporte.
- 2FA para afiliados (D3) antes de abrir a decenas.
- TLS con verificación (D4) si el host lo permite.
- Push/email de retención y atribución de beta.

## 6. Matriz de decisión

| Fase | Impacto | Esfuerzo | Riesgo | ¿Bloquea beta? |
|---|---|---|---|---|
| 0 Verificación | Alto | Bajo | Bajo | Sí |
| 1 Ingreso LITE | Alto | Medio | Medio | Sí |
| 2 Operación móvil | Alto | Medio | Medio | Sí (para LITE) |
| 3 Medición | Medio | Medio | Bajo | No |
| 4 Autoservicio | Medio | Alto | Medio | No |
| 5 Lanzamiento | Alto | Bajo | Bajo | Sí |

## 7. Métricas de la beta

- **Time to first point** (alta → primer punto acreditado).
- % de afiliados que acreditan en las primeras 24 h.
- Canjes por afiliado y por Rabbitter.
- Retención 7/30 días de Rabbititters.
- Tickets de soporte por afiliado.
- Errores 5xx en altas y en `scan/*`.

## 8. Gobernanza

- Un corte por fase; commit con su trinquete actualizado en el mismo commit.
- Cambios aditivos; flag para revertir; respaldo donde el fallo sea visible.
- Pruebas: typecheck, tests, build y smoke en cada corte.
- Deploy y push solo con autorización explícita.
- Toda afirmación con evidencia; si no se ejecutó, `NOT VERIFIED`.

## 9. Preguntas abiertas

1. ¿Autoaprobar LITE con límites o revisión manual al inicio?
2. ¿Capacidad Bunz inicial y tope por defecto?
3. ¿Sellos por visita o por monto?
4. ¿PWA LITE o habilitar el portal en la app nativa?
5. ¿Quién da soporte a los primeros LITE y por qué canal?
6. ¿Se mide la beta con referidos/QR desde el día uno?

## 10. Checklist de lanzamiento

- [ ] D1 pedido real en 626 verificado.
- [ ] L2 alta de afiliado verificada.
- [ ] L3 alta de Rabbitter verificada.
- [ ] L4 legal vigente y aceptación registrada.
- [ ] L5 token temporal borrado y rate limits revisados.
- [ ] F1/F4 en producción con flag probado.
- [ ] F2/F3/F6 operables desde el teléfono.
- [ ] Soporte y monitoreo activos.
- [ ] Rollback escrito por fase.

## 11. Decisiones tomadas (2026-12-09)

Contexto: beta en **Bucerías**, localidad pequeña, con aprobación manual.

| ID | Decisión | Implicación |
|----|----------|-------------|
| **DEC-1** | **Aprobación manual** de todo afiliado en esta fase (Marco). | F1 no autoaprueba. Se persiste la solicitud y se aprueba desde God. La automatización por tipo de negocio se diseña después, con datos reales. |
| **DEC-2** | **Capacidad inicial = modelo actual**: la misma fórmula de `/api/apply` (ventas × recompensa × meses, topes 1.000–200.000). | No se inventa una capacidad nueva. Se añade un flujo de **solicitud de aumento** desde el panel del afiliado. |
| **DEC-3** | **Sellos**: pendiente de definición. | Ver §12. Para la beta no son requisito; el cashback y las ofertas cubren el caso. |
| **DEC-4** | **Mismo portal**, con menos módulos según **modelo (POS/LITE) + nicho + capacidades**. | No se crea un portal LITE aparte. Se reutiliza `niches.capabilities` y `participationModel`; el portal `/business` debe consumirlos como ya hace `/m`. |
| **DEC-5** | **Soporte**: app (soporte) + Telegram (bot, hoy “Rabbitty bot” → renombrar a **Bunzy**, solo visual) + Bunzy en admin. | Bunzy ya tiene `SUPPORT_PLAYBOOK`, tickets en hilo de soporte y bandeja `/god/soporte`. Falta aprovisionarlo con la beta (LITE, canjes, capacidad) y el cambio visual del bot. |

### Tareas derivadas de DEC-5

1. Revisar `SUPPORT_PLAYBOOK` y el prompt de Bunzy: cubrir LITE, puntos, canjes,
   capacidad y solicitud de aumento.
2. Añadir contexto de la beta (Bucerías, aprobación manual) al playbook.
3. Verificar que un afiliado LITE llegue a soporte desde el portal y desde el bot.
4. Cambio visual del bot (nombre/logo) en BotFather y assets; sin cambio de lógica.

## 12. Sellos (para decidir, no implementado)

**Qué son**: una tarjeta de lealtad por **visitas**. Cada visita acredita un
sello; al completar N, el cliente recibe una recompensa. Premia **frecuencia**,
no monto; el cashback (Bunz) ya premia monto.

**Cómo encajaría sin duplicar**:
- El sello se acredita con el **escáner existente** (`/business/scan`), que ya
  identifica al Rabbitter y ya tiene los tres modos (dar, cobrar, canjear).
- La recompensa se emite como **oferta/campaña existente** (Bunz o producto),
  no como un motor nuevo.
- Requiere estado por cliente/negocio (visitas del ciclo), tope diario e
  idempotencia por visita.

**Riesgos**: abuso (escanear varias veces), costo en Bunz si la recompensa es
grande, y complejidad de soporte (“no me sumó el sello”).

**Recomendación**: no implementarlo para la beta. Si se quiere probar, hacerlo
como “1 sello por visita, tope 1/día, 10 sellos → recompensa fija”, con el
escáner actual y una tabla pequeña de visitas.

**Preguntas para decidir**: N (sellos por ciclo), recompensa (Bunz o producto),
tope diario, y si aplica a LITE, POS o ambos.

## 13. Estado de ejecución

### 2026-12-09 — Fase 1, paso 1 (implementado, sin desplegar)

Hallazgo: `/api/apply` **ya persiste** el negocio `PENDING`, el usuario
AFFILIATE y los topes Bunz. No se crea tabla de solicitudes ni flujo paralelo.

Cambios en `landing-page`:

- `POST /api/apply` acepta `participationModel` (`POS` | `LITE`, default `POS`),
  lo guarda en `ownedBusinesses.participationModel`, en `verificationData` y lo
  incluye en el aviso de Telegram.
- Formulario `/negocios`, paso 5: selector “Solo puntos” / “Tengo caja o POS”.
- Sin migración: la columna ya existe.

Verificado: typecheck 13/13, tests 361, build del landing. `POST /api/apply`
con cuerpo inválido responde 400 sin escribir.

Pendiente: deploy (autorización), una solicitud real LITE y confirmar que God la
muestra y aprueba como LITE. Después: “solicitar más capacidad”.

### 2026-12-09 — Fase 2, paso 1 (implementado, sin desplegar)

- `business/layout.tsx` lee `participationModel` y adapta la navegación:
  LITE ve “Puntos y canjes” y “Ofertas”; POS conserva “Escáner (Caja)” y
  “Ofertas · Stock”.
- `business/scan` adapta título y modos: LITE solo “Dar puntos” y “Canje”
  (sin “Cobrar Bunz”); POS mantiene los tres.
- Sin cambios en endpoints ni en el flujo de cobro.
- Pendiente: deploy, prueba en dispositivo y el resto de F2 (portal en app
  nativa) + F6 (historial de canjes).

### 2026-12-09 — Fase 2, paso 2 (implementado, sin desplegar)

- **Portal en app nativa**: `business/layout.tsx` ya no expulsa siempre a `/`.
  Consulta `/api/business`: si hay negocio, se queda (afiliado POS o LITE); si
  no (consumidor), vuelve a la app. Sin red, no bloquea.
- **Bot de Telegram**: el webhook reconfiguraba el menú en cada `/start`
  (`setChatMenuButton` con web_app), por eso BotFather no bastaba. Ahora:
  - `TELEGRAM_APP_BUTTONS=1` lo vuelve a mostrar; por defecto está **apagado**.
  - Apagado: el menú se restaura a `default` (quita el botón viejo) y el welcome
    no incluye el botón “Abrir Rabbitty”.
  - No se elimina ningún flujo ni mensaje del bot.
- Pendiente: F6 (historial de canjes), deploy y prueba en dispositivo.

### 2026-12-09 — F6 hecho (sin desplegar)

- `GET /api/business/redemptions`: historial de canjes del negocio (solo
  lectura, últimos 50, sin datos personales más allá del nombre).
- Página `/business/redemptions` y entrada “Canjes” en la navegación (POS y LITE).
- `resolveBusinessForCaller` centraliza la autoridad del negocio; ofertas lo usa.

## 14. Capacidades LITE y Rabbitty Pay (propuesta, no implementado)

### Cómo da y recibe puntos hoy

| Flujo | Endpoint | Qué pasa |
|---|---|---|
| Dar puntos | `POST /api/business/scan/mint` | El negocio escanea el QR del Rabbitter, captura el monto y se acredita cashback. Pasa por `checkOperation` y descuenta capacidad. |
| Canjear (recibir) | `POST /api/offers/validate` | El Rabbitter compra una oferta con Bunz; recibe un código; el negocio lo valida en el escáner. |
| Cobrar Bunz | `POST /api/business/scan/charge` | Crea una **orden real**; por eso se ocultó a LITE (no tiene POS donde verla). |

### Por qué LITE no puede cobrar con tarjeta hoy

- `pay/capabilities` exige `merchantPaymentAccounts.chargesEnabled` de la
  sucursal.
- El alta (`/api/apply`) crea `ownedBusinesses`, pero **no** `branches` ni
  `restaurants`. Sin sucursal no hay cuenta Connect ni checkout.
- El webhook de pagos ya sabe mintear cashback de un pago fiat, así que la
  automatización del puntaje existe; falta la puerta.

### Diseño propuesto: capacidades por negocio

1. Columna `capabilities` (jsonb) en `ownedBusinesses` (migración aditiva) con
   flags: `points`, `rabbittyPay`, `offers`, `canjes`, `memberships`,
   `reservations`. Default según modelo/nicho; editable desde God.
2. Al aprobar un LITE con `rabbittyPay`: crear sucursal virtual (`branches` +
   `restaurants`) y su `merchantPaymentAccounts` (Connect) si no existe.
3. Checkout LITE: monto libre (sin menú) o carrito de la app; al confirmar el
   pago, el webhook acredita Bunz automáticamente (sin escanear).
4. `scan/charge`: mantenerlo oculto para LITE sin POS; si el negocio habilita
   `rabbittyPay`, el cobro va por el checkout, no por el escáner.
5. UI: el portal muestra solo las capacidades activas (ya se hizo con el modelo).

Clasificación: **SPECIFICATION ONLY**. Requiere migración, Connect y pruebas
reales; no se implementa hasta que Marco lo autorice.

### 2026-12-09 — Fase 9, paso 1 (implementado, sin migrar ni desplegar)

Corrección de producto: **dar, cobrar y canjear Bunz existen en todos los
modelos**. LITE no pierde “Cobrar Bunz”; solo cambia el copy. El escáner vuelve
a mostrar los tres modos para LITE.

Capacidades por negocio:

- `ownedBusinesses.capabilities` (jsonb, `{}` = defaults) + migración
  `0052_business_capabilities.sql` (aditiva e idempotente, sin aplicar).
- `resolveBusinessCapabilities`: defaults por modelo y nicho; `rabbityPay`
  apagado por defecto en LITE y activable por God; `points`, `bunzPay` y
  `canjes` **nunca se apagan**.
- 6 pruebas unitarias.

Pendiente de F9:

- **F9.2** sucursal virtual al aprobar LITE (`branches` + `restaurants` +
  Connect opcional). Sin ella, “Cobrar Bunz” y Rabbitty Pay fallan por falta de
  sucursal.
- **F9.3** checkout LITE de monto libre (Rabbitty Pay) sin tocar el checkout POS.
- **F9.4** automatización del puntaje al confirmar el pago.
- Aplicar la migración y desplegar solo cuando F9 esté completo.

### 2026-12-09 — F9.2 (implementado, sin desplegar)

Corrección: la aprobación de God (`approveOwnedBusiness`) **ya crea**
`restaurants` + `branches` para cualquier negocio aprobado, también LITE. No
hace falta una “sucursal virtual” nueva; por eso “Cobrar Bunz” tiene dónde
operar en cuanto el negocio está aprobado.

- `pay/capabilities` respeta `resolveBusinessCapabilities`: si `rabbityPay` está
  apagado (default en LITE), la tarjeta no se ofrece aunque Connect esté listo,
  con el motivo explícito. Bunz sigue siempre disponible.
- La columna `capabilities` y su migración siguen sin aplicar; el predeploy las
  aplica al desplegar.

Pendiente F9.3/F9.4:

- **F9.3** cobro LITE con Rabbitty Pay: orden de **monto libre** (sin menú) y
  PaymentIntent con la cuenta Connect de la sucursal; reutiliza `pay/setup` y el
  webhook. No toca el checkout POS.
- **F9.4** puntaje automático al confirmar el pago (el webhook ya mintea fiat;
  falta asegurar que una orden sin ítems también lo dispare).

### 2026-12-09 — F9.3 implementado (sin migrar ni desplegar)

Cobro LITE con tarjeta, monto libre:

- `packages/api/src/services/liteCharge.ts`: valida monto ($10–$5,000),
  capacidad `rabbityPay` y Connect (`chargesEnabled`); crea una orden
  `PENDING_PAYMENT` sin ítems (IVA incluido) y devuelve el enlace firmado
  (`payUrlFor`). Idempotente por `orders.idempotencyKey` (`lite_<biz>_<clave>`).
- `POST /api/business/lite/charge` (portal): sesión + rate limit + negocio
  autorizado; 409 con motivo si falta capacidad o Connect.
- `/business/charge`: monto, concepto, QR y link copiable.
- Entrada “Cobrar” en la navegación **solo para LITE**. El checkout POS y
  `pay/setup` no se tocaron.

No verificado con Stripe real: no hay negocio LITE con Connect de prueba. La
prueba requiere cuenta test y un cobro mínimo.

### F10 — Mini contabilidad LITE (diseño, siguiente)

Objetivo tipo “Square lite”: ver lo del día sin POS.

- Ventas por método (Bunz, tarjeta, efectivo si se registra), propinas, canjes y
  ticket promedio.
- Fuente: `orders` + `payments` COMPLETED + `offerRedemptions` VALIDATED; sin
  migración.
- Pantalla `/business/ledger` con resumen del día y lista de movimientos.
- Opcional después: corte de caja y exportación CSV.

### 2026-12-09 — Fricción de tarjeta y F10 contabilidad (sin desplegar)

- **“Cobrar” solo aparece si el negocio puede cobrar tarjeta**: el portal
  consulta `pay/capabilities` y exige `card.available`. Si no hay Connect o
  capacidad `rabbityPay`, la opción no existe. Entrar directo a `/business/charge`
  muestra un aviso simple (“Cobro con tarjeta no disponible”) y un atajo para
  cobrar con Bunz. Sin mensajes técnicos de Stripe.
- **POS intacto**: no se tocó el checkout ni el botón de tarjeta del POS.
- **F10 contabilidad LITE**: `getBusinessLedgerPayload` en el API (lectura) +
  `GET /api/business/ledger` + `/business/ledger` con selector Hoy/7 días,
  ventas por método (Bunz, tarjeta, efectivo), propinas, ticket promedio y
  canjes. Entrada “Contabilidad” solo en LITE. Sin migración.

Pendiente: F9.4 (puntaje automático al pagar), prueba real con Connect test y
deploy cuando LITE esté completo.

### 2026-12-09 — F9.4 (implementado, sin desplegar)

- `reconcileOrderCashback` no depende de `orderItems`: calcula sobre el pago
  fiat y el pagador. Una orden sin ítems (cobro LITE) sí puede acreditar Bunz.
- Se añadió el vínculo faltante: si la orden nace sin `customerId` (LITE), al
  liquidarse se asigna el pagador (normalizando `usr_`). Así el pago aparece en
  el historial del cliente. Solo si estaba vacío; el POS no cambia.
- ADR-018: `paymentCore` pasa a 7 escrituras (31 archivos / 122).
- **NOT VERIFIED con Stripe real**: falta negocio LITE con Connect test.

## 15. Agregadores y gaps del “Square LITE” (2026-12-09)

### ¿Un LITE puede recibir pedidos de Uber Eats / Rappi / Didi?

Técnicamente **sí** para la ingesta:

- `aggregatorOrders` normaliza `UBER_EATS | RAPPI | DIDIFOOD`.
- El webhook resuelve la sucursal por conexión (`aggregatorConnections`:
  provider + storeId) o por `branchId` legacy. Un LITE aprobado ya tiene
  sucursal, así que puede conectar una tienda y el pedido entra como orden
  pagada (`channel` + `externalProvider`).

Gaps reales:

1. **No hay dónde verlo**: el portal LITE no tiene bandeja de pedidos. El POS y
   el KDS son quienes los muestran. Sin ellos, el pedido existe pero nadie lo
   atiende.
2. **Rappi y Didi no están integrados productivamente**: solo Uber Eats tiene
   webhook firmado. Rappi/Didi figuran en el tipo y en un formato legacy/simple,
   sin verificación de firma ni credenciales.
3. **Catálogo**: el mapeo (`aggregatorMenuMap`) asume menú. Un LITE de servicios
   no tiene ítems que mapear; cae en placeholder.
4. **Aceptar/rechazar**: el pedido entra pagado; no hay flujo de aceptación para
   LITE.

Recomendación: **vista de pedidos en el portal LITE** (F11) antes de prometer
agregadores; después, integraciones reales de Rappi/Didi.

### Otros huecos del “Square LITE”

| Hueco | Impacto | Nota |
|---|---|---|
| Propina en el cobro LITE | Medio | Hoy el cobro es monto plano; faltan 10/15/20 |
| Corte/cierre de día + CSV | Medio | La contabilidad ya resume; falta cierre y exportación |
| PIN para validar canjes | Alto | Hoy cualquier sesión del negocio valida; conviene PIN de staff |
| Catálogo de servicios + citas | Medio | Existe por nicho (`services/bookings`); activarlo para LITE |
| Facturación (CFDI) | Bajo | Ya existe en admin; decidir si aplica a LITE |
| Sellos / frecuencia | Medio | F7, pendiente de definición |
| Pedidos de la app | Alto | Igual que agregadores: falta bandeja en el portal |

### 2026-12-09 — Stripe único y bandeja de pedidos LITE (sin desplegar)

- **Stripe Connect es la fuente única**: `stripeConnect.ts` crea/reutiliza la
  cuenta por sucursal y `paymentCore` cobra siempre contra
  `merchantPaymentAccounts`. LITE y POS comparten el mismo mecanismo; lo único
  distinto es la capacidad `rabbityPay` y el monto libre. No hay módulo paralelo
  que mantener.
- **Bandeja de pedidos** (reutilizable por nicho): `getBusinessOrdersPayload`
  en el API, `GET /api/business/orders` y `/business/orders` con Hoy/7 días,
  canal (App, Uber Eats, Rappi, Didi), estado, total e ítems. Entrada “Pedidos”
  solo en LITE. Capacidad `orders` añadida.
- Los pedidos de agregadores ya se listan cuando entran; falta la integración
  productiva de Rappi/Didi (firma) y aceptar/rechazar.

### Gaps decididos

- **Sellos**: **no** se implementan (duplican el esfuerzo de puntos).
- **Facturación**: se queda como está en el admin, pendiente.
- **Propina en cobro LITE**: ya existe en `/pay` (el cliente la elige al pagar);
  no se duplica en la orden para no cobrarla dos veces.
- **PIN para validar canjes** y **CSV/corte**: pendientes, siguiente bloque.

### 2026-12-09 — PIN de canjes y corte CSV (sin desplegar)

- **PIN de canjes**: tabla `business_pins` (hash salt+scrypt, migración 0053 sin
  aplicar). `GET/POST /api/business/pin`; `offers/validate` exige PIN **solo si
  el negocio lo configuró** (si no, flujo actual por sesión). Se configura en
  Configuración y se captura en el escáner (modo Canje).
- **Corte CSV**: `GET /api/business/ledger/export?range=` y botón CSV en
  Contabilidad. Resumen del periodo + movimientos; sin persistir cierre.
- Pruebas del formato de PIN (4–6 dígitos).

### Servicios y citas: validación de generalidad (no implementado)

Estado real:

- `reservations` es una **reserva de mesa** (`partySize`, `tableId`), no una cita
  de servicio.
- **No existen** tablas de `services` ni `appointments`.
- `staff` existe (empleado, rol, PIN, costo/hora) pero no se enlaza a citas.
- El nicho puede activar `services/bookings`, pero el modelo de datos sigue
  siendo de mesas.

Conclusión: para salones, barberías, spa o consultorios **no se puede reutilizar
`reservations` tal cual**; hace falta un módulo de citas general.

Diseño general propuesto (mismo para todos los nichos de cita):

1. `services`: negocio/sucursal, nombre, duración, precio, buffer, activo.
2. Relación `service_staff`: qué empleado puede dar qué servicio.
3. `appointments`: servicio, empleado, cliente (usuario o nombre/teléfono),
   inicio/fin, estado, seña/pago, notas, clave idempotente.
4. Disponibilidad: horario del negocio + turnos de `staff` + bloqueos; slots
   calculados en servidor.
5. Portal: `Servicios` (catálogo) y `Agenda` (día/semana) reutilizables; cliente
   reserva desde la ficha del negocio.
6. Capacidad `services` decide si aparecen; `bookings` se mantiene para mesas.

Es un módulo nuevo, no una extensión de `reservations`; se puede construir una
vez y activar por nicho.

## 16. Módulo general de citas/servicios (iniciado)

Objetivo: un solo motor para salones, barberías, spa y consultorios, sin tocar
`reservations` (mesas).

Implementado (sin migrar ni desplegar):

- Migración `0054_services_appointments.sql` y esquema: `services`,
  `service_staff`, `appointments`.
- `appointmentSlots.ts`: generación pura de slots, buffer, solapes y zona
  horaria (`zonedDate`), con pruebas.
- `appointments.ts`: `getServiceSlots` (día del negocio, citas ocupadas) y
  `createAppointment` (validaciones, idempotencia, solape y empleado del
  negocio).
- Capacidad `services` (se activa por nicho).

Pendiente:

1. Endpoints del portal: servicios (CRUD), agenda (día/semana), slots y crear
   cita.
2. Portal: **Servicios** y **Agenda** reutilizables; reserva desde la ficha del
   negocio.
3. Seña/pago de la cita (reutilizar el cobro LITE).
4. Recordatorios y cancelación.
5. Pruebas con base migrada y en dispositivo.

### 2026-12-09 — Citas: los 4 puntos (sin migrar ni desplegar)

1. **Endpoints del portal**
   - `GET/POST /api/business/services`, `PATCH /api/business/services/[id]`.
   - `GET /api/business/availability?serviceId&date&staffId` (slots).
   - `GET /api/business/agenda?date=`, `POST /api/business/appointments`,
     `PATCH /api/business/appointments/[id]` (estado).
2. **Portal**: `/business/services` (crear/editar/pausar) y `/business/agenda`
   (día, nueva cita, confirmar/cancelar/completar). Navegación por capacidad
   `services`.
3. **Seña**: la cita con `depositCents` genera un cobro LITE; la orden lleva
   `appointment:<id>` y al liquidarse la cita queda `paymentStatus=PAID`.
4. **Recordatorios y cancelación**: cron `/api/cron/appointments` (GET/POST)
   envía push a las citas de las próximas 24 h y marca `reminderSentAt`;
   workflow `.github/workflows/appointments-reminders-cron.yml` cada hora.
   Cancelar notifica al cliente si tiene cuenta.

Pendiente: aplicar `0054`, deploy, reserva pública desde la ficha del negocio,
email de recordatorio y pruebas con base migrada/dispositivo.

### 2026-12-09 — Reserva pública y email de recordatorio (sin desplegar)

- **Reserva pública**: `GET /api/business/[id]/services` y
  `/availability`; `POST /api/business/[id]/appointments` (Rabbitter con
  sesión, idempotente, negocio aprobado y no sandbox). Página
  `/affiliate/[id]/book` con servicio, fecha, slots y confirmación.
  En la ficha aparece “Reservar cita” cuando el negocio tiene agenda
  (`capabilities.appointmentBookingEnabled`).
- **Email de recordatorio**: `appointments.customerEmail`; el cron envía push y
  email (Resend) en la ventana de 24 h y marca `reminderSentAt`. El portal
  permite capturar el correo al agendar.

Pendiente: aplicar `0054`, desplegar, activar `services` en el nicho y probar
con base migrada/dispositivo.

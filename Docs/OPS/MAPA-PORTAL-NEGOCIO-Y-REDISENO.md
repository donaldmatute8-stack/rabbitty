# Portal de Negocio — mapa funcional, auditoría y propuesta de rediseño

> Estado: **mapa/auditoría hecha; rediseño visual NO implementado (fase final)**.
> Fecha: 2026-12-25. Probado en staging local (`localhost:3100`) con Playwright
> usando una sesión temporal de `appreview` (dueño de `Café Prueba` y
> `Restaurante Prueba`), viewport móvil 420×900 y escritorio 1440×900.
> Plan de implementación del rediseño: `Docs/OPS/PLAN-REDISENO-UX-UI.md`.

## 1. Alcance y acceso

- El portal vive en **web/TMA** (`/business/*`). En la **app iOS nativa** el
  perfil oculta la tarjeta “Portal de Negocio” a los Rabbitters
  (`isNativeApp`); el layout permite abrir `/business` con sesión de dueño.
- Modelo del negocio activo en staging: `Café Prueba` (`POS`, nicho `cafe`,
  capabilities `{}` → defaults: `rabbityPay=true`, `services=false`).
- Se cargaron las 14 rutas del portal: **todas respondieron 200**, sin errores
  de API ni errores de consola de página en la carga (solo un
  `[Affiliate Ledger] Fetch error` transitorio durante una interacción).

## 2. Matriz de rutas y funciones

| Ruta | Función actual | API / recurso | Visible en nav | Hallazgos |
|---|---|---|---|---|
| `/business` | Dashboard del negocio: datos, “Escanear consumo”, “Mi código”, métricas (Tickets/Clientes/Hops/Bunz dados), Motor de crecimiento, Kit de impresos, Cuadre de caja, Marketplace, Capacidad de Bunz, tasa de recompensa, Reservaciones Stock y sub-tabs (Analíticas, Libro, Clientes, Ajustes) | `/api/business`, `/api/business/growth-signals`, `/api/business/ledger`, `/api/business/transactions`, `/api/business/campaigns`, `/api/reservations`, `/api/chat/bunzy-comunicados` | Sí (Panel Principal) | Ver hallazgos de navegación móvil, ledger y tasa |
| `/business/scan` | Escáner de Caja: Dar Bunz, Cobrar Bunz, Canje; cámara + código manual/PIN | `/api/business`, `/api/business/scan/mint`, `/api/business/scan/charge`, `/api/business/scan/charge/settle`, `/api/offers/validate` | Sí (Escáner Caja / Puntos y canjes) | Depende de cámara/permisos; no se probó escaneo físico en esta pasada |
| `/business/offers` | Ofertas/Stock: lista y alta de ofertas (precio Bunz, unidades, límite por persona); muestra respaldo disponible | `/api/business/offers` | Sí (Ofertas · Stock) | Funcional; estado vacío claro |
| `/business/redemptions` | Canjes entregados (solo lectura) | `/api/business/redemptions` | Sí (Canjes) | Estado vacío “Aún no hay canjes” |
| `/business/clients` | Página de clientes | — | Sí (Mis Clientes) | **Placeholder**: “Próximamente podrás ver el historial de tus clientes aquí.” |
| `/business/settings` | PIN de canjes, acceso a Turnos POS, “Más ajustes Próximamente” | `/api/business/pin` | Sí (Configuración) | Incompleta para configuración operativa (horarios, sucursales, equipo, Stripe) |
| `/business/orders` | Bandeja de pedidos app/agregadores, filtros Hoy/7 días | `/api/business/orders?range=` | No en nav POS (sí en LITE) | Bug corregido: mostraba “0 artículos”; ver §3 |
| `/business/accounting` | Contabilidad: ventas, propinas, canjes, por método (Bunz/Tarjeta/Efectivo), movimientos, CSV | `/api/business/accounting`, `/api/business/accounting/export` | No en nav POS (sí en LITE) | Refleja ventas de prueba: $110 Bunz + $55 Tarjeta = $165 |
| `/business/reports` | Cuadre y reporte oficial: venta total, impuestos, ítems vendidos, tickets, folio | `/api/business/audit-report` | Vía tarjeta “Cuadre de caja” | Funcional; datos de staging correctos |
| `/business/pos-shifts` | Avisos/renovación de turnos POS | `/api/business/pos-shifts` | Enlace desde Settings | Funcional; estado “sin turnos próximos a vencer” |
| `/business/marketplace` | Integración Uber Eats (pasos de alta, Store ID, publicar menú) | `/api/business/marketplace` | Vía tarjeta Marketplace | Solo Uber Eats; sin conectar; copy de trámite con Uber |
| `/business/services` | Catálogo de servicios/citas (duración, precio, buffer, seña) | `/api/business/services` | Condicional (`caps.services`) | Ruta accesible por URL directa aunque capability=false |
| `/business/agenda` | Agenda de citas del día y cobro de seña | `/api/business/agenda`, `/api/business/services`, `/api/business/appointments`, `/api/business/appointments/[id]`, `/api/business/lite/charge` | Condicional (`caps.services`) | Ruta accesible por URL directa aunque capability=false |
| `/business/charge` | Cobrar con tarjeta (pensado para LITE) | `/api/business/lite/charge`, `/api/pay/capabilities`, `/api/business` | Condicional (`LITE` + cardAvailable) | Ruta accesible por URL directa en negocio POS |

## 3. Hallazgos y correcciones

### Corregidos en esta pasada

1. **Pedidos con “0 artículos”** (`packages/api/src/services/businessOrders.ts`)
   - Causa: subconsulta Drizzle correlacionada generaba
     `WHERE "orderId" = "id"` sin calificar; `"id"` resolvía al `order_items.id`
     interno y siempre daba 0.
   - Fix: `FROM "order_items" AS oi WHERE oi."orderId" = "orders"."id"`.
   - Verificado: API devuelve `itemsCount=1` por orden (antes 0).

2. **“Libro Mayor” en 0 con Bunz dados** (`telegram-miniapp/src/app/api/business/ledger/route.ts`)
   - Causa: filtraba `payerSubjectId/payeeSubjectId === business.id` (UUID crudo),
     pero los asientos canónicos usan prefijo `biz_<id>`.
   - Fix: acepta `[business.id, `biz_${business.id}`]` en agregados, filtro y
     dirección del statement.
   - Pendiente: reconstruir app y validar que el modal “Libro” muestre los
     55 Bunz dados y movimientos.

3. **Tasa de recompensa ofrecida al 50 % con tope de emisión 40 %**
   - `MobileAffiliateDashboard` tenía slider `max=50`; `/api/business` PATCH no
     validaba el tope global (`BUNZ_MAX_PCT`).
   - Fix: `GET /api/business` expone `rewardCapPct`; slider y etiqueta usan el
     tope vigente; PATCH rechaza con 400 una tasa mayor al tope.
   - Pendiente: reconstruir app y validar UI/API.

### Hallazgos abiertos (para rediseño / saneamiento funcional)

- **Navegación móvil del portal rota/incompleta:** en `<md` el sidebar de
  negocio está oculto y el layout renderiza el `BottomNav` del consumidor
  (Ra, chat, escáner, perfil), no las secciones del portal. Desde el dashboard
  móvil se llega a Escáner, Reportes y Marketplace, y hay sub-tabs modales,
  pero **Ofertas, Canjes, Clientes y Configuración no tienen enlace visible**;
  solo por URL directa. En escritorio el sidebar sí tiene 6 ítems.
- **Dos experiencias de portal en paralelo:** el layout de escritorio usa
  páginas-ruta (`/business/offers`, `/business/settings`, etc.) mientras el
  móvil usa un dashboard único con modales (`Analíticas/Libro/Clientes/Ajustes`).
  Conceptos duplicados: Libro modal vs Contabilidad; Clientes modal vs
  `/business/clients`; Ajustes modal vs `/business/settings`.
- **Módulos condicionales sin guard de página:** `/business/services`,
  `/business/agenda`, `/business/charge`, `/business/orders`,
  `/business/accounting`, `/business/marketplace` renderizan por URL directa
  aunque el modelo/capabilities no los muestre en nav. Revisar si las APIs
  protegen cada operación o si falta guard de UI/servidor.
- **Funciones placeholder:** `/business/clients` y parte de `/business/settings`
  (“Más ajustes Próximamente”); no hay gestión de horarios/sucursales/equipo/
  Stripe Connect desde el portal.
- **Jerga y densidad:** “Hops”, “Stock”, “Capacidad para recibir”, “Reservaciones
  Stock”, “Motor de crecimiento”, “Bunzy Co-Pilot”, “Cuadre de caja”; métricas
  y tarjetas con `text-[10px]`/`text-[11px]` y baja jerarquía visual.
- **Inconsistencia visual:** el dashboard móvil usa tokens CSS (`--bg-*`), pero
  varias páginas del layout usan clases claras fijas (`text-gray-500`,
  `bg-white`) que chocan con tema oscuro; estilos de botones/tamaños distintos.
- **Datos a revisar:** “Capacidad 4,043 B / autorizado 4,000 B” (el stock puede
  superar lo autorizado por recompensas emitidas); aclarar si es esperado.
- **Marketplace:** solo Uber Eats y en estado “Sin conectar”; el flujo de alta
  depende de trámite externo.
- **Escáner:** no se probó escaneo con cámara física en esta pasada (solo render
  de la pantalla); validar con dispositivo/permisos cuando se retome.
- `GET /api/business` (`?all=1`) devuelve `businesses` sin `rewardCapPct`; si se
  usa multi-negocio, agregar el campo también a cada item.

## 4. Pruebas realizadas (evidencia)

- Playwright headless, sesión staging de `appreview`:
  - 14 rutas `/business*` → HTTP 200; sin `pageErrors` ni `consoleErrors` de
    carga; sin respuestas `/api/*` ≥400.
  - Dashboard móvil: clic en sub-tabs `Analíticas`, `Libro`, `Clientes`,
    `Ajustes` abre los modales; clic en `Escanear consumo` → `/business/scan`;
    `Cuadre de caja` → `/business/reports?businessId=…`; `Marketplace` →
    `/business/marketplace`.
  - Capturas en `/tmp/portal-*.png` (no versionadas).
- `GET /api/business/orders?range=7d` → `itemsCount=1` tras el fix.
- `GET /api/business/ledger` y UI del Libro: pendiente de rebuild/validación.
- `GET /api/business` → `business` incluirá `rewardCapPct=40`; pendiente de
  rebuild/validación.

## 5. Propuesta de rediseño (VISUAL — dejar para el final)

> Objetivo: que el portal se sienta intuitivo, con bloques grandes, letras
> grandes, menos jerga y una sola navegación consistente en móvil y escritorio.
> No implementar hasta cerrar el mapa de cableado y las pruebas funcionales.

### Principios

- **Una sola arquitectura de información** para móvil y escritorio; evitar
  dashboard-modal en móvil + páginas separadas en escritorio.
- **Tipografía mínima**: cuerpo ≥16 px, títulos 22–28 px, métricas 28–36 px;
  eliminar `10–11 px` como texto principal.
- **Bloques grandes y táctiles**: tarjetas con una acción primaria clara,
  botones ≥48 px, separación generosa, contraste AA.
- **Lenguaje natural**: “Gana Bunz”, “Cobra”, “Ofertas”, “Pedidos”, “Clientes”,
  “Dinero”, “Configuración”; jerga solo con explicación contextual.
- **Un tema visual**: tokens CSS en todas las páginas; fuera `text-gray-*` /
  `bg-white` hardcodeados.
- **Progressive disclosure**: lo avanzado (fiscal, marketplace, auditoría)
  dentro de “Finanzas” o “Más”, no compitiendo en la portada.
- **Estados vacíos útiles** con acción siguiente y textos cortos.

### Navegación propuesta (4–5 secciones)

1. **Inicio** — estado del negocio, ventas de hoy, Bunz dados, alertas
   (inventario bajo, campañas), accesos grandes: Escanear / Cobrar / Ofertas.
2. **Operación** — Escáner (Dar/Cobrar/Canje), Pedidos, Turnos/Caja, Marketplace
   (si aplica), Servicios/Agenda (si capability).
3. **Ofertas y Catálogo** — Ofertas/Stock, catálogo/menú si aplica, campañas.
4. **Clientes** — clientes frecuentes, historial, campañas de retención
   (reemplaza el placeholder actual).
5. **Dinero** — Contabilidad, Cuadre/Reportes, Libro/Auditoría, tasa de
   recompensa con tope visible, estado de Stripe/Rabbitty Pay.
6. **Configuración** (perfil/menú) — horarios, sucursales, PIN, equipo,
   notificaciones, cuenta.

### Mapeo de cableado final (checklist para no romper al rediseñar)

| Bloque | Rutas/APIs actuales | Capability/rol | Prueba mínima al rediseñar |
|---|---|---|---|
| Inicio | `/api/business`, `growth-signals`, `transactions`, `ledger` | Dueño/staff según `resolveBusinessForCaller` | Carga 200, métricas reales, sin errores consola |
| Escáner | `/business/scan`, `scan/mint`, `scan/charge`, `scan/charge/settle`, `offers/validate` | POS/LITE; siempre on | Abrir, pestañas, flujo manual/código |
| Pedidos | `/business/orders`, `businessOrders.ts` | `caps.orders` (hoy siempre true) | Items count, filtros 7d/hoy, estados |
| Ofertas/Stock | `/business/offers`, `/api/business/offers` | `caps.offers` siempre | Alta/lista/estado vacío |
| Clientes | `/business/clients` (placeholder), API futura | pendiente | Definir backend antes de rediseñar |
| Contabilidad | `/business/accounting`, `businessLedger.ts`, export CSV | `caps`/modelo | Totales por método, CSV |
| Reportes/Cuadre | `/business/reports`, `audit-report` | dueño/admin | Folio, totales, tickets |
| Libro/Auditoría | `/api/business/ledger`, modal Libro | dueño/admin | Sumas EARN/SPEND con prefijo `biz_` |
| Tasa recompensa | `/api/business` GET/PATCH; slider dashboard | dueño/admin, `BUNZ_MAX_PCT` | Guardar ≤ tope, rechazo > tope |
| Turnos POS | `/business/pos-shifts`, `/api/business/pos-shifts` | POS | Carga y avisos |
| Marketplace | `/business/marketplace`, `/api/business/marketplace` | feature Uber | Carga/estado sin conectar |
| Servicios/Agenda | `/business/services`, `/business/agenda`, appointments | `caps.services` | Guard de ruta + CRUD |
| Cobrar tarjeta | `/business/charge`, `/api/business/lite/charge` | LITE + cardAvailable | Guard de ruta + capability |
| Rabbitty Pay / Stripe | `merchant_payment_accounts`, `/api/pay/*` | `chargesEnabled` | Onboarding/link/estado |

### Fases sugeridas

1. **Saneamiento funcional previo (antes del visual):** rebuild/validar los
   fixes de `orders/ledger/tasa`; decidir guards de rutas condicionales;
   definir alcance de Clientes/Settings/Stripe Connect en portal.
2. **Unificar navegación e información:** una sola shell responsive, mapa de
   4–5 secciones, rutas claras y enlaces desde móvil; retirar duplicados.
3. **Aplicar sistema visual:** tipografía grande, bloques, tokens, colores,
   accesibilidad, estados vacíos/carga/error.
4. **Regresión:** Playwright de portal (todas las rutas + acciones) y Maestro de
   la app que consume los mismos APIs; validar permisos/capabilities.

---

## 6. Actualización Fase 0 ejecutada (2026-12-25)

- **Navegación móvil propia:** `src/components/business/BusinessBottomNav.tsx`
  reemplaza al `BottomNav` de consumidor en `/business` (Inicio, Escáner/Pedidos,
  Ofertas, Canjes/Contabilidad, Ajustes) con targets ≥56 px.
- **Guards de rutas condicionales:** `business/layout.tsx` redirige a `/business`
  cuando `/business/charge` no corresponde (`LITE + cardAvailable`) o
  `/business/services`/`/business/agenda` sin capability `services`.
  Validado con Playwright en negocio POS.
- **Clientes funcional:** servicio `packages/api/src/services/businessClients.ts`
  + `GET /api/business/clients` + página `/business/clients` + modal del
  dashboard alimentado con datos reales (cruza `transactions` y `orders`).
  Validado con `appreview`: 1 cliente, 6+ visitas, Bunz y gasto reales.
- **Configuración funcional:** `/business/settings` edita nombre/descripción/
  dirección/giro y horario (días ISO 1–7, apertura/cierre) con validación en
  `PATCH /api/business`; muestra estado de Rabbitty Pay y conserva PIN/Turnos POS.
- **Validados tras rebuild:** `orders itemsCount=1`, Libro con `-55 B / 3
  emisiones` y `+165 B / 3 canjes`, slider/validación de tasa a `40% máximo`.
- **Arquitectura:** suite API completa en verde (383 passed / 4 skipped),
  schema-guard staging OK, typecheck API/admin OK; `cron/maintenance` y
  `businessClients` movidos a `packages/api` para respetar fronteras.
- **Sigue pendiente:** rediseño visual completo de las pantallas restantes
  (ver `PLAN-REDISENO-UX-UI.md`); onboarding Stripe UI en portal; módulos
  Clientes/Settings ampliados si producto lo requiere.

**Clasificación:** Fase 0 funcional del portal `IMPLEMENTED + WIRED`; mapa y
auditoría `IMPLEMENTED + WIRED` en este documento; rediseño visual completo
`SPECIFICATION ONLY` (Fase 1 iniciada con shell/nav y pantallas Clientes/Settings).

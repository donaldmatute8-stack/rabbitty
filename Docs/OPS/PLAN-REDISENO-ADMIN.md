# Plan de rediseño de `apps/admin` (Admin / POS / God)

> **Desplegado en producción 2026-12-26** (commit admin `15336abc`, Railway deployment
> `c0677ec9-6b60-4a02-94b5-52d33de94a27`). Verificación y rollback en
> `PLAN-DEPLOY-GO-LIVE.md` → “Registro post-deploy 2026-12-26”.

> **Estado: FASE 1–3 IMPLEMENTADAS EN LOCAL (2026-12-25) — pendiente de
> validación visual de Marco y de terminar Fases 4–6 antes del deploy.**
> Decisión de Marco: **Opción A** — `/business` (portal de negocio) se queda como
> superficie móvil-first fácil para el dueño; `apps/admin` sigue siendo el panel
> completo y denso para operación, POS, empleados, configuración avanzada y God.
> **No se hace deploy hasta completar y validar este rediseño** (decisión de
> Marco). Se avanza por fases sin tocar el cableado ni las pantallas de POS/KDS.
>
> Alcance de este documento: plan técnico/visual. No autoriza push ni deploy.
> Implementado local: `admin-shell.css`, sidebar/topbar/drawer/CommandMenu,
> Dashboard overview, Personal & Roles, Dinero, Turnos de Caja, Menú, Academy
> (búsqueda/deep links) y armonización scoped de páginas legacy.
> **Iteración UX (2026-12-25):** navegación sin duplicados (POS/Kiosko solo en
> topbar; Recorrido Virtual y guías/manual/soporte dentro del menú «Ayuda»),
> pilar «Equipo & dispositivos» con pestañas internas (Personal, Turnos,
> Terminales, Reloj checador), pilares colapsados por defecto con auto-expansión
> del activo, un único item activo por ruta (sin dobles colores), scroll rosado,
> tooltips en iconos del header, alertas con color y ajustes iPad/márgenes.
> **Iteración densa (2026-12-25):** scrollbar restaurado al valor exacto de
> `globals.css` (sin override), `/table-layout` rediseñado (cabecera grande,
> paleta horizontal por categorías, lienzo amplio + inspector lateral, pointer
> events para touch/iPad, auto-grid de mesas legacy y fix de doble offset),
> Inventario rediseñado, Configuración con hero + tabs, y Reportes/Auditoría
> armonizado vía CSS.
> **Cierre de pulido (2026-12-25):** God Admin separado del sidebar (sin toggle
> «God Mode/Vista Afiliado»): sección propia `/god/*` con su navegación, botón
> **God Admin** en el header y botón separado **Tenants** (`/god/tenants`) solo
> para God Admin con 2FA y fuera de impersonación; Marketing/God revisados,
> smoke de 16 rutas desktop + iPad sin errores ni overflow. Pendiente: validación
> visual final de Marco, deploy cuando lo autorice y smoke/checklist productivo.
> **QA final y nichos (2026-12-26):** barrido automático de las 80 páginas
> estáticas del admin en 1280, 1024 y 820 px: 0 overflow, 0 botones cortados,
> 0 errores de render; fixes en `/reports` (acciones en wrap), `/loyalty`
> (simulador responsive) y `/settings/stripe-callback` (Suspense SSR). Readiness
> (header + overview) ahora es por nicho/capacidades/módulos activos
> (`features`, `wizardApplicableIds`); "Estado de mesas" se oculta con aviso y
> accesos a habilitar/ajustar cuando el nicho o módulo no lo permite; overview
> con accesos directos a cada sección; Marketing con sus 10 rutas + Estrategia
> verificadas en sidebar (`admin-nav-check`). Seguridad God: `godAdminProcedure`
> rechaza Vista Tenant; `/api/rabbit-chair/approve`, `/api/verify-business` y
> bypass God de `/api/uploads/product` exigen 2FA; probado tenant normal 403,
> God sin 2FA 401, God con 2FA 200.
> **Ronda UX 2 (2026-12-26):** reservaciones leen solo la tabla real
> `reservations` (`trpc.reservations.list`), sin derivar de órdenes; mock legacy
> de staging eliminado (36 filas → 0). Personal & Roles: guía "¿Cómo se opera?"
> colapsable. Analíticas Pro activada en staging para los 6 restaurantes
> (`restaurants.analyticsProEnabled=true`); en producción se aplica en el deploy.
> Overview: hero/KPIs con más aire dentro del margen, nueva sección "Dinero &
> Contabilidad" (ventas hoy/mes, IVA, gastos operativos, balance) y accesos
> directos ampliados. Rieles de cobro: query `payments.getFeeBreakdown` con
> desglose real Rabbitty (1 % uso del riel + comisión marketplace si activa) +
> Stripe (3.6 % + $3 + IVA) + neto estimado. Menú: chips de categoría con
> editar/eliminar visibles. Carta & Productos: `CatalogTabs` en las 8 pantallas.
> Reportes: `ReportsTabs` unifica Inteligencia Financiera y Cuadre & Auditoría
> como vistas separadas (interactiva vs documento imprimible). Lealtad y
> Membresías: mismo sistema visual; Membresías con tabs, 4 KPIs, planes en
> tarjetas, analíticas avanzadas en `<details>` y estado de carga explícito.
> Configuración: sidebar sin duplicado de pagos, tabs Negocio / Módulos y legal /
> Pagos / Seguridad con sync `?tab=`, sin cards ni links duplicados; subpáginas
> con márgenes `adm-page`. Validación: auditoría 80 páginas × 3 viewports
> (1280/1024/820) 0 issues, build admin rc=0, API 388 passed / 4 skipped,
> `admin-nav-check` y `guides-check` rc=0.
> **Pasada QA funcional (2026-12-26, sin deploy):** corregidos los bloqueantes
> detectados en la revisión de runtime: kiosko QR ahora lee `result.data.status`
> y contempla `CANCELLED/EXPIRED/FAILED`; helper `god-trpc` sin `superjson`
> aplicado a las 10 páginas God (lecturas y mutaciones con input volvieron a
> funcionar); SQL God corregido (`"creditLimit"/"creditUsed"/
> "totalBunzEarned"/"totalBunzSpent"` citados, `ledger_entries`, fecha ISO en
> `getGrowthFundFundingPreview`, `dbSize` real de 36 MB); `/loyalty` ya no llama
> endpoints God-only como tenant ni pinta mocks (1,542/245,000/reglas demo): usa
> `loyalty.getLevels` real, oculta tesorería/distribución global sin God y las
> reglas quedan etiquetadas como simulador no persistente; Reservaciones
> desktop ahora crea/confirma/completa/cancela (migración
> `0060_reservations_legacy_nullable.sql` para columnas legacy `NOT NULL` de la
> tabla compartida); enlaces `/support` corregidos a `/?chat=support`; iframe de
> Menú TV desbloqueado con `X-Frame-Options: SAMEORIGIN` + `frame-ancestors
> 'self'`; `/invoices` y `/waitlist` enlazados en sidebar/CommandMenu (renombrado
> “Configuración CFDI (PAC)” vs “Facturas emitidas”); `/strategy` retirada del
> nav mientras siga “Próximamente”; CommandMenu sincronizado (categoría Dinero &
> Contabilidad); títulos del topbar en español; `admin_key` eliminado del enlace
> de Campañas (queda pendiente rotar la llave en landing-page); estados de carga
> en Membresías y Reportes; aria-labels en Menú TV. Validado con Playwright
> (tenant + God), typecheck, tests API y build.

---

## 1. Objetivo y principios

Rediseñar `apps/admin` para que se sienta **moderno, amplio y claro** sin perder
densidad ni funciones, respetando **todo** lo ya cableado (rutas, guards, tRPC,
permisos, módulos, God Mode, sucursal, impresión, POS).

Principios rectores:

1. **Cero regresión funcional.** No se cambian rutas, contratos tRPC, guards,
   permisos por rol, `MODULE_BY_HREF`, `activeModules`, `ALWAYS_VISIBLE`, God
   Mode/impersonación, branch context ni el flujo de impresión.
2. **POS/KDS/comandero/kiosko intocables** en esta fase: viven en `(pos)` y
   tienen su propio layout. Se validan antes y después, pero no se rediseñan.
3. **Pantallas grandes en secuencia.** Un **overview integrado** en `/` que
   cuenta la operación de un vistazo (dinero, pedidos vivos, equipo, Bunz,
   readiness, avisos) y desde ahí baja a las pantallas siguientes sin saltos.
4. **Un patrón claro por tipo de pantalla** (ver §4): vistas de datos en
   TypeScript, paneles/drawers para acciones rápidas, slides/flujos guiados para
   onboarding/tour/guías, y fullscreen para operación en vivo.
5. **Drawer moderno, no “tactito system”.** Menos cápsulas de neón, menos
   bordes pastel apilados; superficies neutras, un solo acento de marca,
   jerarquía por tipografía/espacio, esquinas contenidas, transiciones cortas.
   Se conserva la identidad oscura Rabbitty y se eliminan ruidos visuales.
6. **Densidad útil.** El admin es para operar: tablas cómodas, filtros y
   acciones a la mano, sin esconder datos detrás de 4 taps. La legibilidad
   manda; los micro-textos de 9–10 px se reservan a metadatos no críticos.
7. **Reutilizar antes de crear.** Se apoya en `@rabbitty/ui`, tokens de
   `@rabbitty/design` y en el sistema visual v2 de `/business` (`business-portal.css`)
   solo como referencia de tokens; no se comparte el layout móvil.
8. **Progressive delivery.** Fase por fase, con flag/rollback y validaciones
   (`admin-nav-check`, typecheck, build, suite API, smoke de POS).

---

## 2. Inventario actual (código real)

- **Grupos de rutas:** `apps/admin/src/app/(dashboard)` (~46 páginas: `/`,
  `money`, `reports`, `reports/audit`, `cash-shifts`, `staff`, `menu`, `inventory`,
  `kitchen`, `marketing/*`, `god/*`, `settings/*`, `academy`, `operations-manual`,
  `onboarding`, `sandbox`, `demo`, etc.), `(pos)` (`/pos`, `/kiosk`, `/comandero`),
  y rutas públicas (`/login`, `/pay/[orderId]`, `/magic`, `/privacy`,
  `/menu-board/[branchId]`, `/rabbit-chair`, `/m/[page]`, `/setup-2fa`, etc.).
- **Shell actual:** `apps/admin/src/app/(dashboard)/layout.tsx` (auth NextAuth,
  2FA God/Admin, onboarding y consentimiento) → `DashboardClientWrapper.tsx`
  (sidebar inline/overlay, top bar, drawer Bunzy de 5 pestañas, branch selector,
  readiness, notificaciones, guards por rol CASHIER/WAITER/KITCHEN) →
  `AdminSidebar.tsx` (853 loc; pilares Operación, Dinero, Carta, Lealtad,
  Configuración, Marketing Studio y God Mode; filtrado por módulos activos).
- **Búsqueda/navegación:** `CommandMenu.tsx` (⌘K/Ctrl+K, 40 comandos por
  categorías) y chips de herramientas dentro del drawer de Bunzy.
- **Guías:** `academy/page.tsx` (32 guías actuales tras extensión, roles admin/
  pos/marketing/phygital), `operations-manual/page.tsx` (manual imprimible con
  pestañas caja/POS/kiosko/comandero/KDS/Bunz/FAQ), `DOCS/GUIAS/*` (2 guías
  internas) y `telegram-miniapp/src/lib/support-content.ts` (FAQs + docs de app).
- **Bunzy en admin:** `DashboardClientWrapper` llama `trpc.bunzy.chat`
  (`packages/api/src/routers/bunzy.ts`) con prompt operativo amplio, pero sin
  directorio de módulos/enlaces; el drawer solo muestra texto plano.
- **Estilos:** `apps/admin/src/app/globals.css` (Tailwind v4 + tokens
  `@rabbitty/design/tokens`, scrollbars rosas, reglas de impresión térmica/A4),
  sin archivo de estilos propio del shell admin.

---

## 3. Contrato intocable (frontera del rediseño)

No cambiar en fases 1–5:

- Rutas/hrefs existentes de `AdminSidebar.tsx`, `CommandMenu.tsx`, top bar y
  páginas (se pueden **agregar** favoritos/recientes/búsqueda, nunca romper URLs).
- `MODULE_BY_HREF`, `MODULES_STORAGE_KEY`, evento `rabbitty-modules-changed`,
  `ALWAYS_VISIBLE`, lógica de filtrado por `activeModules`.
- `DashboardClientWrapper`: auth/roles redirects (`CASHIER`/`WAITER`→`/pos`,
  `KITCHEN`→`/kitchen`), 2FA, `BranchContext`, `SidebarContext`,
  `ReadinessBar`, `RestaurantSwitcher`, `SandboxBanner`, `OnboardingGate`,
  `BusinessConsentGate`, `ImpersonationChip`, notificaciones.
- Grupo `(pos)`: `pos/page.tsx`, `kiosk/page.tsx`, `comandero/page.tsx`,
  `comandero/layout.tsx`, `(pos)/layout.tsx` y `next.config.ts` (CSP, headers de
  caché de `/pos`, `/comandero`, permisos de cámara/Bluetooth).
- `apps/admin/src/app/api/**` y routers tRPC (`packages/api`): sin cambios de
  contrato. El rediseño consume los mismos queries/mutations existentes.
- `globals.css`: reglas de impresión térmica/A4 (`#thermal-printable-receipt`).
- Entradas críticas que deben seguir existiendo tal cual: `/pos`, `/kiosk`,
  `/comandero`, `/kitchen`, `/staff`, `/staff/shifts`, `/settings/terminals`,
  `/menu`, `/money`, `/reports/audit`, `/cash-shifts`, `/inventory`,
  `/memberships`, `/loyalty`, `/academy`, `/operations-manual` y `/?chat=support`.
  Verificación automática: `node scripts/admin-nav-check.mjs`.

---

## 4. Sistema visual y patrones de pantalla

### 4.1 Tokens y estética

- Archivo nuevo scoped: `apps/admin/src/styles/admin-shell.css` (importado solo
  en el layout del dashboard, sin tocar `globals.css` ni `(pos)`).
- Tokens: fondo `#09090B`, superficies `#111113` / `#17171A` / `#1D1D21`,
  bordes `rgba(255,255,255,.08)`, texto primario `#F5F5F7`, secundario `#A1A1AA`,
  acento `--rabbitty-pink #E91E63` (uso puntual), semánticos emerald/amber/cyan/
  purple solo para estados y KPIs.
- Tipografía Outfit (ya cargada): títulos 22–28 px, cuerpo 13–14 px en admin
  denso, metadatos 11–12 px; métricas 28–36 px. Se elimina la combinación de
  `text-[9px]`/`text-[10px]` para información operativa.
- Superficies sobrias: radio 12–16 px, sin glow excesivo ni bordes-píldora en
  cada bloque; sombra solo en drawers/modales; separación por espacio y hairlines.
- Movimiento: 150–220 ms ease-out; respetar `prefers-reduced-motion`.

### 4.2 Patrones por pantalla

| Patrón | Uso | Pantallas |
|---|---|---|
| **Overview integrado** | Resumen grande en secuencia: KPIs, operación viva, dinero, equipo, Bunz, readiness, avisos y accesos directos; cada bloque enlaza a su módulo | `/` (dashboard) |
| **Pantallas de datos TS** | Tablas/grids densos con filtros, búsqueda, export, acciones en fila y drawer de detalle | `reports`, `reports/audit`, `cash-shifts`, `money`, `expenses`, `inventory`, `staff`, `suppliers`, `purchases`, `menu`, `marketing/audiences`, `god/*` |
| **Paneles / drawers** | Acciones rápidas y detalle sin salir de la pantalla: editar empleado/producto, ver pedido, notificaciones, Bunzy workspace, selector de sucursal, ayuda contextual | Shell global + módulos con edición |
| **Slides / flujos guiados** | Secuencias paso a paso con progreso: onboarding del negocio, recorrido virtual `/demo`, lector de guías `/academy`, sandbox | `onboarding`, `demo`, `academy`, `sandbox` |
| **Fullscreen operativo (estable)** | Pantallas de operación en vivo; no se rediseñan en esta iniciativa | `/pos`, `/kiosk`, `/comandero`, `/kitchen` |
| **Editores y wizards** | Formularios largos por secciones/pestañas con guardado explícito | `settings/*`, `perfil-negocio`, `memberships`, `menu-boards` |

### 4.3 Drawer/shell moderno

- **Sidebar:** misma estructura de pilares y mismos hrefs; colapsable a rail de
  iconos; secciones con etiquetas más limpias (sin emojis en el título del
  grupo), búsqueda rápida y sección “Favoritos/Recientes” (localStorage con
  fallback a nada). Estado activo por ruta actual. God/Marketing switchers se
  conservan idénticos.
- **Top bar:** título contextual de sección + breadcrumb corto, Command Menu
  (`⌘K`) mejorado (rutas + guías + acciones), botón Bunzy, POS/Kiosko, refresh,
  branch selector; menos botones decorativos, mismos acciones existentes.
- **Drawer derecho (Bunzy Workspace / notificaciones / detalle):** cabecera
  compacta, pestañas con subrayado en vez de 5 píldoras de colores, cuerpo con
  scroll propio, foco atrapado y cierre con Esc/backdrop; enlaces de Bunzy
  clicables (rutas internas y docs); quick links a guías y manual.
- **Paneles de detalle:** `Sheet` lateral derecho reutilizable (480–560 px) con
  cabecera fija y acciones al pie; en móvil se convierte en bottom sheet.

---

## 5. Arquitectura de información y navegación

Se mantienen los pilares actuales (sin romper `MODULE_BY_HREF`):

1. **Operación En Vivo:** Dashboard, Recorrido Virtual, Sandbox, Estrategia
   Bunzy, Cocina/KDS, Kiosko, Turnos y Reloj, Mapa de Mesas, Reservaciones,
   Reputación, Terminales POS, Reloj checador.
2. **Dinero & Contabilidad:** Resumen de dinero, Turnos de Caja, Reportes,
   Cuadre & Auditoría, Reembolsos, Gastos, Conciliaciones, Rieles de cobro,
   Facturación CFDI.
3. **Carta & Productos:** Platillos & Menú, Tienda & Envíos, Recetas, Inventario,
   Órdenes de compra, Proveedores, Precios Dinámicos, Menú Digital TV.
4. **Lealtad & Membresías:** Cashback Bunz, Membresías, Nichos, Catering,
   Guías & Academy, Ayuda & Soporte, Manual Operativo.
5. **Configuración:** Mi restaurante & POS, Mi negocio, Pasarela & Stripe,
   Personal & Roles, Impresoras, Hardware, Sincronización POS, Ajustes.
6. **Marketing Studio** (mismo switcher y subpilares) y **God Mode** (se
   conservan tal cual; solo se aplica el pase visual al shell).

Mejoras de navegación sin cambiar destinos:
- Command Menu con búsqueda difusa (label/keywords/ruta) y sección de guías.
- En el lector de guías: “Abrir módulo” y “Preguntar a Bunzy”.
- Deep links: `/academy?guide=<id>`, `/?chat=bunzy&ask=<pregunta>`,
  `/?chat=support` (existente).
- `/business` agrega un acceso “Panel avanzado (Admin)” que abre
  `NEXT_PUBLIC_ADMIN_URL` (fallback `https://admin.rabbitty.me`).

---

## 6. Componentes nuevos propuestos (`apps/admin/src/components/shell/`)

| Componente | Responsabilidad |
|---|---|
| `AdminShell` | Layout visual del `(dashboard)` (sin tocar guards ni providers) |
| `AdminSidebar` (evolucionado) | Mismos datos de pilares; rail colapsable, búsqueda, activo, favoritos |
| `AdminTopbar` | Breadcrumb contextual, acciones existentes, CommandMenu, Bunzy |
| `Panel` / `Sheet` | Drawer/panel lateral reutilizable con foco, Esc y scroll |
| `PageHeader` | Título, subtítulo, acciones; consistente en todas las páginas |
| `KpiTile` | Métrica grande con contexto y enlace |
| `DataTable` / `FilterBar` | Tabla densa accesible con filtros y estados vacío/carga/error |
| `Stepper` / `Slides` | Flujos guiados (onboarding/tour/guía) con progreso |
| `GuideReader` | Lector de guías con búsqueda, roles, deep link y acciones |
| `BunzyText` | Render de respuestas de Bunzy con enlaces clicables |

Se construyen sobre `@rabbitty/ui` (`Card`, `Button`, `Dialog`, `Input`,
`toast`) para no duplicar primitives.

---

## 7. Fases de ejecución

> **Avance local (2026-12-25):** Fase 0 baseline OK; Fase 1 shell/tokens/drawer/
> CommandMenu OK; Fase 2 overview (`/`) OK; Fase 3 parcial: `staff`, `money`,
> `cash-shifts`, `menu` rediseñados y resto de páginas armonizado vía CSS scoped
> `.adm-shell`; Fase 4 guías/Bunzy/deep links OK (lector Academy); Fases 5–6 y
> revisión visual pendientes.

| Fase | Qué | Riesgo | Criterio de salida |
|---|---|---|---|
| **0. Baseline** | `admin-nav-check`, `guides-check`, typecheck, build, suite API; smoke manual de `/pos`, `/kiosk`, `/comandero`, `/kitchen`, `/staff`, `/settings/terminals`; capturas de referencia | Bajo | Todos verdes; entradas y POS intactos |
| **1. Shell y tokens** | `admin-shell.css`, topbar/sidebar/drawer visual, CommandMenu; sin cambiar lógica ni rutas | Medio | Navegación idéntica; `admin-nav-check` verde; a11y básica |
| **2. Overview** | Rediseño de `/` como overview en secuencia usando los queries actuales (`getDashboardFeed`, `getCrossStoreKpis`, readiness, Bunz, mesas) | Medio | Datos idénticos; acciones existentes (anular con PIN, etc.) funcionan |
| **3. Pantallas densas de alto tráfico** | `staff`, `menu`, `cash-shifts`, `money`, `reports/audit`, `inventory`: PageHeader + FilterBar + DataTable + Sheet | Medio-alto | Mismas mutations/permisos; flujos de empleado y caja probados |
| **4. Paneles, guías y Bunzy** | Sheets de detalle, Academy/Manual con lector y deep links, onboarding en slides, enlaces de Bunzy | Bajo | `guides-check` verde; respuestas de Bunzy con enlaces clicables |
| **5. God y Marketing Studio** | Pase visual de shell + consistencia en sus páginas | Bajo | Sin cambios de permisos ni datos |
| **6. QA y salida** | `admin-nav-check`, typecheck, build, suite API, smoke Playwright de rutas clave, revisión a11y, rollback documentado | Bajo | Todo verde; commit por fase; deploy aparte con autorización |

Cada fase va en commit propio y puede revertirse sin afectar a las demás.

---

## 8. Validaciones y aceptación

- `node scripts/admin-nav-check.mjs` → 0 entradas rotas; incluye `/pos`,
  `/staff`, `/staff/shifts`, `/settings/terminals`, `/kitchen`, `/comandero`,
  `/kiosk`, `/?chat=support`.
- `node scripts/guides-check.mjs` → guías de Academy sincronizadas con el
  directorio de Bunzy y rutas existentes.
- `pnpm --filter @rabbitty/admin typecheck` y `pnpm --filter @rabbitty/admin build`.
- `pnpm --filter @rabbitty/api test` (383+ tests) y typecheck de API.
- Smoke manual/Playwright: login, `/`, `/pos`, `/staff` (alta/edición/baja),
  `/kitchen`, `/settings/terminals`, `/cash-shifts`, `/menu`, `/academy`,
  `/?chat=bunzy&ask=...`, `/?chat=support`.
- Sin errores 500 en consola del navegador; foco y teclado usables en drawer.

---

## 8.1 Baseline ya verificado (2026-12-25)

- `node scripts/admin-nav-check.mjs` → rc=0: 70 hrefs internos del sidebar y
  40 comandos del Command Menu resuelven a 105 rutas reales; 0 rotas; críticas
  (`/pos`, `/kiosk`, `/comandero`, `/kitchen`, `/staff`, `/staff/shifts`,
  `/settings/terminals`, `/menu`, `/money`, `/reports/audit`, `/cash-shifts`,
  `/inventory`, `/memberships`, `/loyalty`, `/academy`, `/operations-manual`)
  presentes; accesos por rol POS/KITCHEN intactos.
- `node scripts/guides-check.mjs` → rc=0 (38 guías sincronizadas con Bunzy).
- Typecheck y build de `apps/admin` OK; suite `@rabbitty/api` 388 passed/4 skipped.
- La suite Maestro completa de la app (`01`→`16`) está en verde; los flujos de
  POS/KDS se re-verificarán manualmente al iniciar la Fase 1.

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Romper POS/KDS/caja por cambios en shell | No tocar `(pos)` ni `next.config.ts`; validación previa/posterior; commits separados |
| Perder entradas por refactor de sidebar | Mantener `hrefs` y `MODULE_BY_HREF`; `admin-nav-check` obligatorio |
| Regresión de permisos/2FA/God | No cambiar guards ni providers; probar con roles/God en staging |
| Duplicar sistemas de diseño | Tokens/admin-shell aislados; `/business` no se modifica salvo el acceso a Admin |
| Exceso de tokens en Bunzy | Directorio compacto (no contenido completo de 35 guías); enlaces a `/academy?guide=<id>` |
| Deploy accidental | El plan no incluye push/deploy; se ejecuta después del Go autorizado |

---

## 10. Relación con `/business` (Opción A)

- `/business` sigue siendo la experiencia móvil-first del dueño (dashboard,
  ofertas, pedidos, clientes, campañas, libro, configuración, más).
- `apps/admin` conserva la profundidad: POS, KDS, caja, inventario, recetas,
  facturación, empleados/terminales, marketing, God, reportes y configuración.
- El dueño puede saltar de `/business` a Admin con el nuevo acceso “Panel
  avanzado (Admin)” cuando necesite configuración mayor.
- Ambos comparten marca/tokens, pero no layout ni navegación. No hay
  consolidación de apps ni migración de sesiones en esta iniciativa.

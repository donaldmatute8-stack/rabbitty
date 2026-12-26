# Plan de rediseño UX/UI — Portal de Negocio y sistema visual

> **Estado: Fases 0, 1 y 2 del PORTAL DE NEGOCIO ejecutadas (2026-12-25).
> Decisión de Marco: Opción A — `/business` queda como portal móvil del dueño y
> `apps/admin` se rediseña aparte, después del deploy, con su propio plan
> (`Docs/OPS/PLAN-REDISENO-ADMIN.md`). App consumidor/landing quedan como están.**
> Fecha: 2026-12-25. Este plan aterriza el mapa/auditoría de
> `Docs/OPS/MAPA-PORTAL-NEGOCIO-Y-REDISENO.md`.
> Ejecutado: `business-portal.css` + `BusinessUI`, shell responsive con sidebar
> agrupado y `BusinessBottomNav`, dashboard nuevo, hub `/business/more`,
> `/business/campaigns`, `/business/ledger`, Clientes, Configuración y pase
> visual global sobre Ofertas/Pedidos/Contabilidad/Reportes/Escáner/Turnos/
> Marketplace/Canjes. Smoke reproducible: `scripts/portal-smoke.mjs`.
> Pendiente: rediseño visual de la app consumidor/admin/landing (fuera de este
> portal) y validación con usuarios reales.

## 1. Objetivo y principios

Lograr que el portal de negocio (y, donde aplique, la app Rabbitter) se sienta
**natural, intuitivo, claro y grande**: bloques generosos, letras legibles,
menús entendibles, menos jerga, una sola navegación y acciones obvias.

Principios:
1. **Una experiencia, no dos.** Móvil y escritorio comparten arquitectura de
   información y componentes; el móvil no usa el `BottomNav` de consumidor
   dentro del portal de negocio.
2. **Legibilidad primero.** Texto de cuerpo ≥16 px; títulos 22–32 px; métricas
   28–40 px; evitar 10–11 px como texto funcional. Contraste AA.
3. **Bloques grandes.** Una acción primaria por bloque, botones/tarjetas
   táctiles ≥48 px, aire y jerarquía; menos tarjetas micro con 6 métricas juntas.
4. **Lenguaje natural.** Nombres claros: “Inicio”, “Operación”, “Ofertas”,
   “Clientes”, “Dinero”, “Configuración”; jerga (`Hops`, `Cuadre`, `Book`,
   `Co-Pilot`) solo con explicación o en niveles avanzados.
5. **Progressive disclosure.** Lo avanzado vive en subsecciones (Reportes,
   Libro/Auditoría, Marketplace, Servicios) sin competir en la portada.
6. **Dark y light consisten tes.** Todos los componentes con tokens CSS; eliminar
   clases hardcodeadas claras/oscuras que chocan entre sí.
7. **Accesible por defecto.** Labels accesibles, foco visible, targets ≥44–48 px,
   soporte de texto grande/dynamic type, reduced motion respetado.
8. **Respetar el backend y permisos.** El rediseño no inventa features: primero
   se cablea/define Clientes, Configuración y guards; el diseño se apoya en
   capabilities y roles reales.

## 2. Insumos actuales (código real)

- Tokens: `telegram-miniapp/src/styles/tokens.css` (Outfit, fondo oscuro
  `#0A0A0A`, acento `#E91E63`, escala actual body 15 px/caption 13/small 12,
  spacing 4–64, radios 8–24, safe areas, tema claro por `data-theme="light"`).
- Componentes reutilizables: `src/components/ui/*` (`Button`, `Card`, `Input`,
  `BottomSheet`, `Tabs`, `EmptyState`, `Skeleton`, `Toast`, `ProfileSubpageLayout`,
  `pay/*`), `src/components/premium/PremiumUI.tsx`, `src/features/business/MobileAffiliateDashboard.tsx`.
- Portal: `src/app/business/layout.tsx` (sidebar escritorio + BottomNav móvil) y
  14 rutas `/business/*` auditadas en `MAPA-PORTAL-NEGOCIO-Y-REDISENO.md`.
- Deuda funcional previa al visual:
  - guards de rutas condicionales (`services`, `agenda`, `charge`, `orders`,
    `accounting`, `marketplace`);
  - `/business/clients` placeholder y `/business/settings` incompleto;
  - unificar la experiencia dashboard-modal vs páginas-ruta;
  - navegación móvil de negocio propia;
  - estados de carga/error/vacío consistentes;
  - copy y límites (tasa ≤ `BUNZ_MAX_PCT`, stock vs autorizado, etc.).

## 3. Sistema de diseño v2 (propuesta)

### 3.1 Tipografía

| Rol | Tamaño mínimo | Peso | Uso |
|---|---|---|---|
| Display / métrica hero | 36–44 px | 800–900 | Saldo/ventas del día, CTA principal |
| H1 / título pantalla | 28–32 px | 800 | Título de sección |
| H2 / bloque | 20–24 px | 800 | Encabezado de tarjeta |
| H3 / ítem | 17–18 px | 700 | Fila/tarjeta |
| Body | 16 px | 500–600 | Texto general, formularios |
| Secondary | 14 px | 500–600 | Ayuda, subtítulos (nunca crítico) |
| Micro | 12 px solo legal/badges | 700 | Etiquetas cortas; no párrafos |

- Escala con `clamp()` para móvil/escritorio; una sola familia (Outfit) y
  jerarquía por tamaño/peso.
- Línea base: 24–26 px en body; máx. 70 caracteres por línea en textos largos.

### 3.2 Colores y superficies

- Mantener marca: `--rabbitty-pink #E91E63`, degradado de marca, superficies
  `--surface-1/2`, tokens de estado.
- Regla de un solo acento; estados solo para estado real (abierto/atención/error).
- Reducir tarjetas con bordes/fondos distintos: 3 niveles de superficie máximo;
  separación por spacing y no por cajas sobre cajas.
- Paridad dark/light con tokens; prohibir `text-gray-*`, `bg-white` sueltos en
  páginas del portal.

### 3.3 Espaciado, radios y componentes

- Grid base 4/8: padding de pantalla 16–20 px móvil, 24–32 px escritorio;
  gaps 12–16; radios 16 (controles), 24 (tarjetas), full (pills/avatars).
- Botón primario 52–56 px de alto, texto 16–17 px; secundario 48–52 px.
- Inputs 52–56 px, label visible arriba (no placeholder como label), error inline.
- Touch target mínimo 48×48 px; foco con outline `--rabbitty-pink` 2 px.
- Movimiento suave y breve; respetar `prefers-reduced-motion`.

### 3.4 Librería de componentes del portal

| Componente | Base actual / acción | Reglas |
|---|---|---|
| `BusinessShell` (nuevo) | layout `/business` | Desktop: sidebar 264 px; Móvil: `BusinessBottomNav` propia (5 ítems) + safe area; header con negocio/estado |
| `BusinessNav` (nuevo) | separar de `BottomNav` consumidor | Inicio, Operar, Ofertas, Dinero, Más/Clientes; item activo claro, iconos 24, label 12–13 |
| `PageHeader` | unificar headers | Título H1, subtítulo corto, acciones a la derecha (48 px) |
| `StatCard` | reemplaza micro-datos | Valor grande 32–40, label 14, tendencia/contexto opcional |
| `ActionTile` | dashboard cards | Icono 28–32, título 17, subtítulo 14, chevron, área completa táctil |
| `PrimaryButton/SecondaryButton` | `ui/Button` | Tamaños sm/md/lg, loading, disabled, iconos |
| `FormField` | `ui/Input` | Label, help, error, teclado adecuado |
| `Sheet` | `BottomSheet` | Un solo patrón para modales y “agregar/editar” |
| `EmptyState` | `ui/EmptyState` | Ilustración/icono grande, copy corto, CTA siguiente |
| `Skeleton/ErrorState` | `ui/Skeleton` | Toda sección con carga/error explícito |
| `Toast` | `ui/Toast` | Confirmaciones cortas; no reemplaza estados de error |
| `BusinessSwitcher` (si multi-negocio) | `/api/business?all=1` | Selector claro con rol y sucursal |

## 4. Arquitectura de información y rutas

### 4.1 Navegación única (propuesta)

```
INICIO        → /business
OPERAR        → /business/scan  · /business/orders · /business/pos-shifts · /business/services · /business/agenda · /business/marketplace
OFERTAS       → /business/offers (Stock + campañas/promos)
CLIENTES      → /business/clients (frecuencia, historial, campañas)
DINERO        → /business/accounting · /business/reports · /business/ledger · Rabbitty Pay/Stripe
CONFIGURACIÓN → /business/settings · horarios · sucursales · PIN · equipo
```

- Móvil: bottom nav de negocio con 5 destinos (`Inicio`, `Operar`, `Ofertas`,
  `Dinero`, `Perfil/Config`), y dentro de `Operar` accesos a Pedidos, Escáner,
  Turnos, Servicios/Agenda, Marketplace.
- Escritorio: sidebar con mismos destinos y subsecciones; mismo orden, mismos
  iconos, mismas etiquetas.
- Rutas viejas (`/business/clients`, modal “Libro”, etc.) se convierten en
  destino o redirección; no duplicar conceptos (Libro vs Contabilidad, Clientes
  modal vs página, Ajustes modal vs página).
- Guards de página/servidor para módulos condicionales; nav solo muestra lo
  habilitado por `participationModel`/`capabilities`/Stripe.

### 4.2 Wireframe textual — Inicio móvil

```
[Header: negocio + estado ABIERTO + cambiar]
[Bloque grande: Ventas de hoy $X · Bunz dados N]
[CTA primaria grande: Escanear / Cobrar]
[Alertas: inventario bajo · promo activa · pedidos por cobrar]
[Accesos grandes 2x2: Ofertas · Pedidos · Clientes · Dinero]
[Resumen de tasa de recompensa: 10% · editar (slider ≤ tope)]
[Campañas / promos activas y presupuesto restante]
[BottomNav negocio: Inicio | Operar | Ofertas | Dinero | Config]
```

### 4.3 Blueprint por sección

| Sección | Debe mostrar | Acciones primarias | Datos/APIs actuales | Pendiente de backend |
|---|---|---|---|---|
| Inicio | ventas hoy, Bunz dados, estado abierto, alertas, accesos, tasa | Escanear, Cobrar, editar tasa, ver promos | `/api/business`, `transactions`, `ledger`, `growth-signals` | resumen consistente de métricas |
| Operar / Escáner | modos Dar/Cobrar/Canje, cámara/QR, entrada manual | escanear, confirmar | `/api/business/scan/*`, `/offers/validate` | pulido de cámara/permisos |
| Operar / Pedidos | lista con ítems, estado, total, filtros | ver detalle, actualizar | `/api/business/orders` | acciones si aplica |
| Operar / Turnos | estado turnos, avisos vencimiento | renovar/autorizar | `/api/business/pos-shifts` | — |
| Operar / Servicios/Agenda | servicios, citas día, seña | crear servicio, agendar | `/api/business/services`, `agenda`, `appointments` | guards por capability |
| Operar / Marketplace | pasos Uber, Store ID | guardar/conectar | `/api/business/marketplace` | estado real de integración |
| Ofertas | lista + creación simple, respaldo/stock, promos activas | nueva oferta, publicar, pausar | `/api/business/offers`, `campaigns` | promos ≥100 % (futuro) |
| Clientes | frecuencia, última visita, Bunz, segmentos | ver cliente, campaña | hoy placeholder | API/consulta de clientes |
| Dinero / Contabilidad | ventas por método, propinas, canjes, movimientos, CSV | filtrar hoy/7d, exportar | `/api/business/accounting`, export | — |
| Dinero / Reportes | cuadre, impuestos, tickets, folio | cambiar rango/exportar | `/api/business/audit-report` | — |
| Dinero / Libro | Bunz dados/canjeados, movimientos | expandir detalle | `/api/business/ledger` (fix aplicado) | — |
| Dinero / Rabbitty Pay | estado Stripe Connect, métodos, fees | conectar/ver estado | `merchant_payment_accounts`, `/api/pay/*` | UI de onboarding/estado en portal |
| Configuración | negocio, horarios, sucursales, PIN, equipo, notificaciones | guardar cambios | `/api/business`, `/api/business/pin` | endpoints de horarios/sucursal/equipo |
| Escáner/operación móvil | accesos desde Inicio sin depender del BottomNav consumidor | — | — | shell propio del portal |

## 5. Orden de implementación (cuando se autorice)

### Fase 0 — Prerrequisitos funcionales (antes del visual)
- Guards de rutas condicionales y revisión de permisos API.
- Definir/implementar backend de Clientes y Configuración (o degradar con
  “Próximamente” bien presentado y fuera de navegación principal).
- Unificar fuente de datos de tasa/stock/ledger; validar fixes recientes con
  regresión automatizada.
- Criterios de aceptación funcionales por sección.

### Fase 1 — Fundaciones del sistema visual
- Actualizar `tokens.css` (escala tipográfica, spacing, superficies, estados,
  focus) y crear primitivos en `components/ui` con story/demo local.
- Crear `BusinessShell` + `BusinessNav` (móvil/escritorio) y retirar
  `BottomNav` consumidor del layout de negocio.
- Crear `PageHeader`, `StatCard`, `ActionTile`, `Sheet`, `FormField`,
  `EmptyState/ErrorState` homologados.
- Aplicar tokens y eliminar hardcodes claros/oscuros en `/business/*`.
- Tests: Playwright de shell/nav (móvil/escritorio), axe/contraste básico.

### Fase 2 — Portal de Negocio (pantalla por pantalla)
1. Inicio (dashboard unificado).
2. Escáner + Pedidos + Turnos.
3. Ofertas/Stock (y espacio para promos futuras).
4. Dinero: Contabilidad, Reportes, Libro, Rabbitty Pay.
5. Clientes y Configuración (según backend disponible).
6. Servicios/Agenda y Marketplace.
- Criterio de salida por pantalla: Playwright ruta + interacción principal +
  estado vacío/carga/error + móvil/escritorio + sin errores consola/API.

### Fase 3 — App Rabbitter (si se incluye en el mismo sistema)
- Aplicar escala tipográfica/bloques a pantallas compartidas (home, perfil,
  wallet, negocio, checkout) sin romper flujos Maestro existentes (re-ejecutar
  01→13 y actualizar snapshots/labels donde cambie texto).
- Cuidar App Store/Telegram/Web; mantener `isNativeApp` y safe areas.

### Fase 4 — QA y salida
- Regresión Playwright portal (todas las rutas + acciones) y Maestro iOS.
- Auditoría de accesibilidad (contraste, labels, targets, dynamic type) y
  rendimiento percibido (carga, skeletons, imágenes).
- Prueba con usuarios reales (5–8 dueños) para validar claridad y tiempos de
  tarea; iterar copy.
- Deploy detrás de feature flag/rollout si es posible; monitoreo de errores.

## 6. Matriz de cableado y no-regresión

Al rediseñar, cada pantalla debe conservar:
- Ruta actual o redirección desde la vieja.
- Llamada a API real (sin datos hardcodeados/mocks).
- Respeto a `participationModel` (POS/LITE), `capabilities`, rol
  (`resolveBusinessForCaller`/admin), sucursal activa y `BUNZ_MAX_PCT`.
- Estados: loading, error, vacío, éxito, offline/lento.
- Trazabilidad con `Docs/OPS/MAPA-PORTAL-NEGOCIO-Y-REDISENO.md` y pruebas
  automatizadas existentes.

## 7. Riesgos y mitigaciones

- **Romper enlaces/notificaciones** que apuntan a `/business-dashboard` o
  `/business/*`: mantener redirects y mapa de rutas.
- **Perder permisos/tenancy** al unificar shell: no mover lógica de auth a
  cliente; conservar guards de servidor.
- **Cambios de texto rompen Maestro**: actualizar flujos con regex tolerantes o
  `testID` accesibles estables.
- **Backend incompleto** (Clientes/Stripe Connect/Settings): no maquetar datos
  falsos; mostrar estado real y roadmap.
- **Sobrealcance**: rediseñar primero portal de negocio; app/admin/landing en
  fases separadas con aprobación.

## 8. Decisiones abiertas (para arrancar diseño)

- ¿El rediseño incluye solo portal de negocio o también app Rabbitter y admin?
- ¿Se unifica `/business` como única shell y se eliminan los sub-tabs modales?
- ¿Clientes/Configuración entran en el MVP visual o se ocultan hasta tener
  backend?
- ¿Se contrata diseño/Figma o se implementa directo con tokens/componentes?
- ¿Métrica de éxito? (ej. tiempo para escanear/cobrar, tareas completadas sin
  ayuda, SUS ≥80, quejas de claridad).
- ¿Timeline y responsable de validar copy con afiliados reales?

---

**Clasificación:** `SPECIFICATION ONLY` (plan). Implementación visual pendiente
de autorización y de cerrar la Fase 0 funcional.

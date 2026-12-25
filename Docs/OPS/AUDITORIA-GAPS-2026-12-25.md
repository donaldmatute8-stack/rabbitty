# Auditoría de gaps y cierre — 2026-12-25

> Estado: auditoría ejecutada en staging local; gaps de código/pruebas cerrados.
> Deploy/Go-Live sigue **pendiente de autorización explícita** (ver
> `PLAN-DEPLOY-GO-LIVE.md`). Nada de producción fue tocado.

## 1. Qué se auditó

- Repo local y commits sin push; staging local (`localhost:3100` app,
  `localhost:3200` admin, Neon rama `staging`).
- Portal de negocio: 14 rutas `/business/*`, layout/navegación, APIs de
  negocio, capabilities/guards, clientes/settings, dashboard y modales previos.
- App iOS: flujos Maestro `01`→`13`, pagos con Bunz, checkout, reward/A+B,
  libros/obligaciones/MCCE/snapshot, notificaciones/outbox.
- Rabbitty Pay: capacidades, `/api/pay/setup`, `/api/pay/verify`, webhook
  firmado/replay, reconciliación de cashback, onboarding Connect test.
- Arquitectura/pruebas: suite API completa, typechecks, build staging,
  schema-guard staging, a11y básica y smoke de carga del portal.

## 2. Gaps encontrados y cierre

| # | Gap detectado | Cierre / estado |
|---|---|---|
| 1 | El dashboard móvil usaba `BottomNav` de consumidor y no enlazaba Ofertas/Canjes/Clientes/Config | `BusinessBottomNav` propio (5 destinos) + hub `/business/more`; desktop sidebar agrupado |
| 2 | Dashboard viejo duplicaba modales (Analíticas/Libro/Clientes/Ajustes) frente a páginas-ruta | Nuevo `BusinessDashboard` + páginas `/business/more`, `/business/campaigns`, `/business/ledger`; se conservaron oportunidades, campañas (pausar/reanudar), analíticas, sociales, clientes y ledger |
| 3 | `/business/clients` era placeholder | Servicio `packages/api/src/services/businessClients.ts` + `GET /api/business/clients` + página funcional + modal del dashboard con datos reales |
| 4 | `/business/settings` incompleto (“Próximamente”) | Edición de nombre/descripción/dirección/giro, horario validado (días 1–7, HH:MM) y estado Rabbitty Pay; conserva PIN y Turnos POS |
| 5 | Rutas condicionales accesibles por URL directa | Guards en `business/layout.tsx`: `/business/charge` requiere LITE+card; `/business/services`/`agenda` requieren `capabilities.services`; redirigen a `/business` |
| 6 | Pedidos mostraban “0 artículos” | Subconsulta correlacionada calificada (`businessOrders.ts`); validado `itemsCount=1` en API y UI |
| 7 | Libro Mayor mostraba 0 con Bunz dados | `/api/business/ledger` acepta sujetos `biz_<id>` (y UUID legacy); validado `-55 B / 3 emisiones`, `+165 B / 3 canjes` (luego actualizado con datos nuevos) |
| 8 | Tasa de recompensa ofrecía 50 % con tope 40 % | `GET /api/business` expone `rewardCapPct`; slider/etiqueta al tope vigente; PATCH rechaza > tope (400) |
| 9 | `orders.bunzPaid` quedaba 0 en pagos Bunz desde app | Checkout BUNZ deriva `bunzPaid` de pagos BUNZ COMPLETED al liquidar; validado `bunzPaid=55` en orden `PAID` |
| 10 | `07_order_checkout` dejaba órdenes `PENDING_PAYMENT` | El flujo cancela el pedido al final (`CANCELLED_BY_CUSTOMER`); staging sin pendientes de pruebas |
| 11 | Fronteras de importación: app importaba schemas DB en Clientes y `cron/maintenance` | Consultas movidas a `packages/api` (`businessClients.ts`, `recordMaintenanceRun`); baseline de importaciones limpio |
| 12 | ADR-018: write extra en checkout (`8 > 7`) | Se eliminó el write extra; `orders.bunzPaid` se actualiza en el mismo write de `PAID`; baseline respetado |
| 13 | Textos <12 px, hardcodes claro/oscuro, targets pequeños, inputs sin label | Sistema visual `business-portal.css` scoped + componentes `BusinessUI`; nueva pasada a11y deja 0 texto <12 px, 0 inputs sin label, 0 overflow, 0 targets pequeños (salvo links inline corregidos) |
| 14 | Sin prueba reproducible del portal (solo scripts temporales) | `scripts/portal-smoke.mjs` versionado: rutas, h1, nav móvil, guards, textos, errores y a11y (requiere `PORTAL_SESSION_TOKEN`) |
| 15 | Webhook Stripe no probado end-to-end | Webhook firmado + replay idempotente en staging; orden `COMPLETED`, intent `SUCCEEDED`; reconciliación cashback `+5` tras caída de app |
| 16 | Onboarding Stripe Connect sin probar | `payments.createStripeConnectLink` genera cuenta Express test y URL `connect.stripe.com` (staging); completar onboarding hosted queda para live/producción |
| 17 | `mardelbull` sin correo | `mistaco@protonmail.com` aplicado en staging; falta aplicar el mismo UPDATE en producción durante deploy autorizado (SQL en plan deploy) |
| 18 | Mapa/plan de diseño sin ejecutar | Fase 0/1/2 del portal ejecutadas (shell, nav, dashboard, pages y sistema visual); consumo app/admin/admin/landing quedan fuera de esta fase |

## 3. Evidencia de verificación (2026-12-25)

- **Maestro iOS:** `01`→`13` 13/13 `rc=0`; tras último rebuild se revalidaron `07` y `13`.
- **Suite API completa:** `48 passed | 1 skipped`, `383 passed | 4 skipped`.
- **Typecheck:** `@rabbitty/api` OK, `apps/admin` OK, `telegram-miniapp` `tsc --noEmit` OK.
- **Build producción staging:** OK (múltiples rebuilds tras cambios).
- **Schema guard staging:** `restaurant` y `core` sin desajustes.
- **Portal smoke (`scripts/portal-smoke.mjs`):** rc 0; 14 rutas cargan, nav móvil
  correcta (5 destinos, sin nav de consumidor), guards `charge/services/agenda`
  redirigen a `/business`, sin errores consola/página, `a11yFailures: []`.
- **A11y/layout portal:** texto mínimo 12–12.5 px, sin overflow horizontal,
  0 labels faltantes; targets pequeños restantes corregidos en dashboard y
  marketplace tras el último pase.
- **Carga smoke:** 25 req concurrentes a home OK (32 ms) y 25 a `/api/business/clients`
  OK (3.3 s); no sustituye prueba de estrés.

## 4. Gaps que quedan abiertos (no bloquean staging; sí el Go)

1. **Deploy/Go:** push, deploy admin/app, dato `mardelbull` en prod, smoke
   productivo y monitoreo post-deploy — requieren tu autorización explícita.
2. **Rabbitty Pay live:** llaves live, onboarding Express real de afiliados,
   webhooks Connect de producción y un cobro live mínimo controlado.
3. **Push nativo real y cámara/QR físico:** dejados al último por decisión de
   Marco; probar en dispositivo antes de release o feature-flag.
4. **App consumidor (fuera del portal):** membresías compra/renovación,
   cupones/QR, deseos, referidos, transferencias, ratings, chat/Bunzy, login
   real OTP/SMS, deep links, eliminación de cuenta, offline/errores, Android/iPad/TMA.
5. **Operación/escala:** monitoreo/alertas, backups/restore drill, carga/estrés,
   auditoría de seguridad y accesibilidad continua.
6. **Rediseño visual fuera del portal:** app Rabbitter/admin/landing siguen con
   su diseño actual; el sistema visual v2 se aplicó al portal de negocio.

## 5. Conclusión

Los gaps funcionales y de pruebas del portal y del motor Bunz/Rabbitty Pay en
staging quedaron cerrados y verificados. El portal de negocio ya tiene sistema
visual v2 completo en sus pantallas. **No se declara “listo para escalar”**
hasta ejecutar deploy/Go y cerrar los puntos 1–5 anteriores.

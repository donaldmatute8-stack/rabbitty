# Plan de deploy, rollback y Go-Live — Rabbitty

> **Estado: DESPLEGADO EN PRODUCCIÓN (2026-12-26, autorización explícita de Marco).**
> Fecha original del plan: 2026-12-25. Ver “Registro post-deploy 2026-12-26” al final
> para commits, deployments, migraciones, rollback disponible y verificaciones.
> Regla dura: no se hace `git push` ni deploy sin autorización explícita en el turno.
> **Decisión vigente (2026-12-25): NO desplegar hasta completar y validar el
> rediseño de `apps/admin`** (`PLAN-REDISENO-ADMIN.md`).
> Este documento deja el runbook listo para ejecutar cuando lo pida.

## 1. Qué cambió en local (candidato a deploy)

Commits locales sobre `main` (no empujados aún):
- `f524af82` — A+B tope de recompensa/campañas y flujos Maestro 09–11.
- `91130708` — flujos 12–13 (beneficios y pago con Bunz).
- `52f10b69` — `orders.bunzPaid`, `07` con cancelación, fixes del portal
  (`itemsCount`, `ledger`, tasa ≤ `BUNZ_MAX_PCT`), mapa/auditoría del portal.
- `55c09a2d` — docs de promos ≥100 % y plan de rediseño UX/UI.
- `e2a60c44` — Fase 0 portal: guards, nav móvil propia, Clientes (API/servicio/
  página/modal), Configuración (datos/horario/PIN/Rabbitty Pay), fixes de
  arquitectura (`businessClients`, mantenimiento) y `orders.bunzPaid`.
- `0f409b0b` — sistema visual v2 completo en `/business`: `business-portal.css`,
  `BusinessUI`, `BusinessBottomNav`, dashboard nuevo, `/business/more`,
  `/business/campaigns`, `/business/ledger`, Clientes/Configuración y pase global.
- `9c1a1614` — operación/vigía: `GET /api/internal/ops-status` read-only,
  `scripts/vigia-check.mjs`, `restore-drill.mjs`, `load-smoke.mjs`,
  `security-audit.mjs`, `portal-crud-smoke.mjs`, flujos Maestro 14–16 y docs OPS.
- **Cambios de seguridad (commit al cierre de esta pasada):** overrides
  `axios ^1.23.0`, `zod 4.6.7`, `websocket-driver 0.8.3`, `tar 8.2.1`; `cheerio`
  eliminado y `importUberEatsMenu` reescrito sin dependencias; ajustes Zod 4
  (`z.record`). `pnpm audit`: **0 high/critical**, 15 moderate, 4 low.
- **Rediseño `apps/admin` completado en local (2026-12-25, sin push):** shell
  `admin-shell.css`, navegación sin duplicados, Equipo & dispositivos con tabs,
  Ayuda en topbar, Dashboard overview, Personal, Dinero, Turnos de Caja, Menú,
  Inventario, Configuración, Plano del local (`/table-layout`), Academia,
  CommandMenu con 38 guías, tooltips, iPad/márgenes, scrollbar original y God
  Admin separado con botón propio + botón Tenants. QA local: build admin rc=0,
  smoke 16 rutas desktop/iPad sin errores/overflow. QA final: 80 páginas
  estáticas x 3 viewports (1280/1024/820) sin overflow ni botones cortados;
  readiness por nicho y mesas condicionales; seguridad God endurecida (2FA en
  todos los endpoints God y bloqueo de Vista Tenant). **Deploy pendiente de
  autorización explícita de Marco.**
- **Guías, Bunzy y Opción A (commit al cierre de esta pasada):**
  - decisión Opción A registrada: `/business` queda móvil-first; `apps/admin`
    conserva POS/KDS/back-office; plan aparte en `PLAN-REDISENO-ADMIN.md`
    (post-deploy, no bloquea este lote);
  - entrada “Panel avanzado (Admin)” en `/business/more` (usa
    `NEXT_PUBLIC_ADMIN_URL`, fallback `https://admin.rabbitty.me`);
  - 6 guías nuevas en Academy (31→37), buscador, deep link `?guide=`,
    “Abrir módulo” y “Preguntar a Bunzy”; FAQ/docs de app actualizados
    (35→38 FAQs, 24→26 docs);
  - Bunzy recibe directorio de 74+ módulos, 38 guías y 7 docs
    (`bunzySystemDirectory.ts`) y el drawer vuelve clicables rutas/URLs;
  - scripts `admin-nav-check.mjs` y `guides-check.mjs`.

Archivos/áreas afectadas:
- `telegram-miniapp`: portal `/business/*`, `/api/business/*`,
  `/api/pos/checkout`, `/api/pos/reward`, `/api/cron/maintenance`, maestro/docs.
- `packages/api`: `businessOrders`, `businessClients`, `maintenance`,
  `bunzControls`, `campaigns` router.
- `apps/admin`: solo consume cambios de `packages/api` (validación de campañas
  contra tope).
- `apps/pos` / `landing-page` / `rabbitty-bot`: sin cambios funcionales propios.

## 2. Estado de verificación previo al deploy (staging local)

| Check | Resultado |
|---|---|
| Maestro iOS flujos `01`→`16` (suite completa) | **16/16 `rc=0`** (incluye 14 perfil, 15 deseos, 16 chat Bunzy) |
| Suite API completa (`@rabbitty/api test`) | 49 archivos passed, 1 skipped · 388 tests passed, 4 skipped (incluye 5 tests nuevos de `bunzySystemDirectory`) |
| Typecheck `@rabbitty/api`, `apps/admin`, `telegram-miniapp`, `apps/pos` | OK |
| Build producción `telegram-miniapp` staging | OK |
| Build producción `apps/admin` | OK (`next build` rc=0) |
| `scripts/admin-nav-check.mjs` | rc=0: 70 hrefs internos sidebar + 40 Command Menu, 0 rotas; críticas `/pos`, `/kiosk`, `/comandero`, `/kitchen`, `/staff`, `/staff/shifts`, `/settings/terminals` presentes |
| `scripts/guides-check.mjs` | rc=0: 38 guías Academy = 37 índice Bunzy, 0 rutas rotas, 0 duplicados; KB esperado 64 chunks |
| Schema guard staging (`restaurant` y `core`) | OK, sin desajustes |
| Portal `/business` v2 (Playwright móvil/escritorio) | 200 en rutas; guards, nav, dashboard, Clientes/Settings, ofertas, campañas, libro |
| `scripts/portal-smoke.mjs` | rc=0, `a11yFailures: []`, 0 labels faltantes, 0 targets pequeños, minFont 12 px |
| `scripts/portal-crud-smoke.mjs` | rc=0: crear/pausar oferta, guardar datos y horario, buscar cliente, pausar/reanudar campaña; datos limpiados |
| Vigía (`scripts/vigia-check.mjs`) local | rc=0; app/admin ok; 0 críticos, 14 ok, 6 warn de staging |
| Restore drill (`scripts/restore-drill.mjs`) | 202 tablas, conteos idénticos, base scratch borrada |
| Carga smoke (`scripts/load-smoke.mjs`) local | 18,658 req, 0 errores (concurrencia 20, 8 s) |
| Auditoría seguridad (`scripts/security-audit.mjs`) | rc=0; 0 secretos versionados; 0 high/critical, 15 moderate, 4 low |
| Webhook Stripe staging (firma + replay) | 200 / duplicate, orden `COMPLETED`, intent `SUCCEEDED`, cashback reconciliado (+5) |
| Onboarding Connect test | Link generado con cuenta test Connect; onboarding real de Express pendiente de UI Stripe |
| Rabbitty Pay `/pay/setup` + `/verify` | OK sandbox; card available; application fee 1 % |

Base de datos: **sin migraciones nuevas** en este lote; `schema-guard` staging
pasa. Aun así, el predeploy de `rabbitty-admin` debe correr `db:predeploy`
(migraciones + guard) y detenerse si hay desajuste.

## 2.1 Decisiones de Marco para el deploy (2026-12-25)

1. **No hacer deploy** hasta completar el rediseño de `apps/admin` y validarlo en local.
2. `apps/pos/public/sw.js` queda **fuera** del commit/deploy (cambio preexistente).
3. Deploy **prebuilt** y controlado, con smoke después (Vercel prebuilt + Railway admin).
4. Railway CLI disponible: usarlo para el deploy/verificación cuando se autorice.
5. Verificar Vercel CLI antes del deploy.
6. **Re-seed del KB de Bunzy aprobado** tras desplegar (`seed-support`).
7. **Confirmar secrets** (GitHub Actions / Railway / Vercel) antes de desplegar.
8. **Cambio de email `mardelbull` → `mistaco@protonmail.com` aprobado** para el deploy.
9. **Restore drill desde dump de producción** aprobado para ejecutar antes/al deploy.
10. **Smoke post-deploy** aprobado.
11. **Rabbitty Pay live**: recordar a Marco validar onboarding real, webhooks Connect
    y cobro live mínimo controlado al momento del deploy.

## 3. Precondiciones antes de tocar producción

1. Autorización explícita de Marco en el turno (“dale al deploy”).
2. Revisar `git status` y commitear todo el lote (sin `apps/pos/public/sw.js` si
   no se quiere incluir; es preexistente).
3. Confirmar que no hay cambios de esquema pendientes ni migraciones sin
   aplicar en producción; correr `db:guard`/`db:predeploy` según `DEPLOY-MANUAL.md`.
4. Backup/verificación de la fila a tocar en producción:
   `mardelbull` (`id f1a46349-79d8-48ea-92e8-8a85d228b285`) solo email a
   `mistaco@protonmail.com`; verificar antes que el correo no exista en
   producción. **No** copiar datos de staging (negocios/órdenes de prueba,
   cuenta Stripe test, sesiones) a producción.
5. Confirmar llaves live de Stripe/Connect, `STRIPE_WEBHOOK_SECRET` de
   producción y webhooks configurados (Your account + Connected accounts).
6. Revisar límite Railway (soft $20/hard $30) y que no haya builds automáticos.
7. **Agregar `OPS_READONLY_TOKEN`** en Railway `rabbitty-admin` (token dedicado
   read-only para `/api/internal/ops-status` y el vigía 24/7; no reutilizar
   `CRON_SECRET`). Ver `OPERACION-VIGIA-24-7-Y-CHECKS.md`.
8. **Verificar `NEXT_PUBLIC_ADMIN_URL`** en el build de la app (Vercel): debe
   apuntar a `https://admin.rabbitty.me` para que el botón “Panel avanzado
   (Admin)” de `/business/more` abra el admin correcto (fallback ya es prod).
9. **Re-seed del KB de Bunzy** tras desplegar la app (cambiaron FAQs/docs):
   ```bash
   curl -sS -X POST https://app.rabbitty.me/api/bunzy/kb \
     -H "x-bunzy-kb-secret: $BUNZY_KB_SECRET" \
     -H "Content-Type: application/json" \
     -d '{"action":"seed-support"}'
   ```
   Debe responder `ok: true`, `seeded >= 64` chunks y certificación semántica;
   opcional `node scripts/bunzy-rag-smoke.mjs`.

## 4. Orden de despliegue (cuando se autorice)

Regla: cambios compatibles hacia atrás; admin primero para que el API/dominio
y validaciones estén listos antes del cliente web.

1. **Push a GitHub** (manual, solo con autorización):
   `git push origin main`
2. **Admin (Railway)**:
   `bash scripts/deploy-railway.sh rabbitty-admin "portal fase 0 + bunz fixes"`
   - El predeploy aplica migraciones/guard; si falla, se detiene.
   - Verificar `/api/health` = 200 y logs sin errores de esquema.
3. **App (Vercel prebuilt)**:
   `bash scripts/deploy-app.sh`
   - El script exige árbol limpio, compara commit contra último deploy,
     construye prebuilt local y hace smoke; si falla, revierte al deployment previo.
4. **Landing / KDS / bot / oracle**: no tocados en este lote; no desplegar
   salvo necesidad explícita.
5. **Dato producción `mardelbull`** (si Marco lo confirma en el deploy):
   ```sql
   UPDATE "users"
   SET email = 'mistaco@protonmail.com'
   WHERE id = 'f1a46349-79d8-48ea-92e8-8a85d228b285'
     AND NOT EXISTS (
       SELECT 1 FROM "users" WHERE lower(email) = 'mistaco@protonmail.com'
     );
   ```
   Verificar resultado `UPDATE 1` y login/identidad; si 0, revisar duplicado.

## 5. Smoke post-deploy (producción, solo lectura/seguro)

- `https://app.rabbitty.me/` → 200 y home carga (sin crear órdenes reales).
- `https://admin.rabbitty.me/api/health` → 200.
- `https://admin.rabbitty.me/api/internal/reads?kind=pay-capabilities&businessId=<negocio-real>` con secreto interno desde servidor → 200 (no imprimir secreto).
- Verificar portal negocio en web con cuenta de prueba/dueño real:
  `/business`, `/business/offers`, `/business/orders`, `/business/settings` cargan;
  `rewardCapPct=40`, libros con datos reales.
- Verificar `/business/more` muestra “Panel avanzado (Admin)” y abre
  `https://admin.rabbitty.me` (nueva pestaña).
- Verificar `/academy` (38 guías, buscador, `?guide=mapa-admin`),
  `/?chat=bunzy&ask=¿Dónde doy de alta a un empleado?` abre el drawer con
  enlaces clicables y `/?chat=support` sigue abriendo Soporte.
- Tras el re-seed del KB de Bunzy (precondición 9), confirmar `ok: true` y que
  `/support/faq` incluye las nuevas preguntas del Portal/Bunzy/Stripe.
- Revisar logs de Vercel/Railway por 10–15 min (errores 500, schema, Stripe).
- No correr flujos que cobren ni creen pedidos reales en producción sin
  autorización; para Rabbitty Pay live, usar únicamente un cobro mínimo
  controlado cuando Marco lo apruebe.

## 6. Rollback

| Capa | Acción |
|---|---|
| App Vercel | `scripts/deploy-app.sh` revierte automáticamente si smoke falla; si no, `vercel rollback`/promover deployment anterior del alias `app.rabbitty.me` y verificar 200. |
| Admin Railway | Re-desplegar commit anterior con `scripts/deploy-railway.sh rabbitty-admin "rollback <commit>"` o rollback desde Railway; verificar health y predeploy. |
| Dato `mardelbull` | `UPDATE "users" SET email = NULL WHERE id = 'f1a46349-...' AND email = 'mistaco@protonmail.com';` (solo si se autorizó el cambio y causa problema). |
| DB/esquema | No hay migraciones destructivas en este lote; si el predeploy falló, producción queda en versión anterior y no se avanza. |

## 7. Go-Live / “Rabbitty listo para usuarios y escalar”

### Qué ya está cubierto (staging)
- **App iOS:** 16 flujos Maestro (login, home, notificaciones, negocio/menú,
  perfil, escaneo, pedido/checkout + cancelación, wallet, wishlist, settings,
  mapa, membresías/cupones, pago con Bunz, secciones de perfil, alta/baja de
  deseo y chat de Bunzy).
- **Pagos/Bunz:** caja + POS admin, pago con Bunz, Rabbitty Pay sandbox
  (`setup`/`verify` y webhook con firma/replay + reconciliación), A+B tope 40 %,
  campañas rechazadas > tope, libros, obligaciones, MCCE shadow, snapshot ciclo,
  notificaciones/outbox.
- **Portal negocio:** sistema visual v2 completo en `/business` (dashboard,
  ofertas, pedidos, clientes, campañas, libro, configuración con datos/horario/
  PIN/Rabbitty Pay, más, reportes, contabilidad, escáner, turnos, marketplace,
  canjes); CRUD smoke y a11y en verde.
- **Operación/escala:** `ops-health` + cron GitHub, `/api/health?strict=1`,
  `GET /api/internal/ops-status` read-only para el vigía, `vigia-check.mjs`,
  `restore-drill.mjs` (202 tablas/conteos idénticos), `load-smoke.mjs` (18,658
  req/0 errores local), `security-audit.mjs` (0 secretos; 0 high/critical),
  `portal-smoke.mjs` con a11y, auto-rollback y respaldos S3 con retención.
- **Calidad:** suite API 383 tests, typechecks, build staging, schema-guard,
  Playwright rutas/CRUD/a11y.

### Bloqueantes/decisiones que siguen abiertos para decir “listo para escalar”
1. **Push nativo y cámara/QR físico:** quedan como pendientes/verificados por
   decisión de Marco (el scanner ya está validado desde admin y usuario
   Rabbitter); **fuera de esta etapa**. Plan y requisitos en
   `PLAN-PRUEBAS-FISICAS-PUSH-Y-CAMARA.md`.
2. **Rabbitty Pay producción:** llaves live ya existen; validar en deploy
   onboarding real Express, webhooks Connect productivos y un cobro live mínimo
   controlado; en iOS el gesto final “Swipe para pagar” no está automatizado.
3. **App consumidor (automatización pendiente por device/seed):** membresías
   compra/renovación, redención real de cupones, transferencia de Bunz, ratings,
   OTP/SMS real, Android/iPad/TMA. (Deseos, referidos, historial, logros,
   seguridad, chat Bunzy, perfil y pago con Bunz ya tienen flujo Maestro; suite
   01→16 en verde.)
4. **Producción / deploy (pendiente de autorización explícita):**
   - push a GitHub y deploy admin (Railway) + app (Vercel prebuilt);
   - configurar `OPS_READONLY_TOKEN` en Railway `rabbitty-admin` y entregar al
     vigía el `HANDOFF-VIGIA-24-7.md`;
   - confirmar `NEXT_PUBLIC_ADMIN_URL` en Vercel (botón Panel avanzado);
   - re-seed del KB de Bunzy (`seed-support`) y verificación semántica;
   - confirmar secrets de workflows (`CRON_SECRET`, `ADMIN_APP_URL`) y que
     `CI`, `Ops Health Invariants` y `Database Backups` estén verdes;
   - aplicar email `mardelbull` → `mistaco@protonmail.com` (solo si se confirma);
   - activar Analíticas Pro en producción para todos los restaurantes:
     `UPDATE restaurants SET "analyticsProEnabled" = true;` (ya aplicado en
     staging; sin esto `/reports` queda en PREVIEW);
   - limpiar reservas mock legacy en producción si existen:
     `DELETE FROM reservations WHERE "branchId" IS NULL AND "reservationTime" IS NULL;`
     (verificar conteo antes; en staging quedó en 0);
   - predeploy aplica `0060_reservations_legacy_nullable.sql` (columnas legacy
     `userId/businessId/title/bunzCost` de `reservations` pasan a nullable para
     que el admin pueda crear reservas sin cupón Bunz); verificar ledger
     `_sql_migrations` y `schema-guard` tras el deploy;
   - rotar la llave `admin_key` histórica de impresos/GTM en `landing-page`
     (se quitó del enlace de Campañas en admin; la constante sigue en landing)
     y mover esa autorización a servidor/sesión firmada;
   - restore drill con el último dump S3 de producción en local (mismo script
     con `RESTORE_DUMP_FILE`);
   - smoke post-deploy y revisar logs 10–15 min.
5. **Moderados de dependencias:** 15 moderate/4 low restantes (dev/build o
   transitivas); actualizar en sprint con regresión, sin auto-fix masivo.
6. **Onboarding Stripe UI** del portal y equipo/sucursales si se requieren.
7. **Rediseño de `apps/admin` (Opción A):** implementado en local y validado
   (80 páginas × 3 viewports sin issues, build admin rc=0, suite API verde,
   `admin-nav-check` y `guides-check` rc=0); detalle en
   `PLAN-REDISENO-ADMIN.md`. Queda la validación visual de Marco y entra en el
   deploy cuando lo autorice (incluye migrar/activar Analíticas Pro en prod y
   limpiar reservas mock legacy si existen).
8. **Re-seed del KB de Bunzy** cada vez que cambien `FAQS`/`DOC_SECTIONS` en
   `telegram-miniapp/src/lib/support-content.ts`; `guides-check.mjs` avala la
   sincronización de guías del admin con Bunzy.

**Veredicto:** listo para staging/demo interna y para iniciar el deploy
controlado cuando Marco lo autorice; tras el deploy + smoke + checklist de
producción, listo para Go-Live controlado.

## 8. Comandos exactos (NO ejecutados aún)

```bash
# 1) commit/push (pedir autorización explícita)
git status
git add <archivos>
git commit -m "..."
git push origin main

# 2) admin (Railway; predeploy migra/verifica)
bash scripts/deploy-railway.sh rabbitty-admin "portal fase 0 + bunz fixes"

# 3) app (Vercel prebuilt + smoke automático)
bash scripts/deploy-app.sh

# 4) verificación post-deploy
curl -s -o /dev/null -w "app %{http_code}\n" https://app.rabbitty.me/
curl -s -o /dev/null -w "admin %{http_code}\n" https://admin.rabbitty.me/api/health
```


---

## Registro post-deploy 2026-12-26

Autorización explícita de Marco en el turno (“te autorizo commit, merge, push y deploy
optimizado y controlado con prebuilt y todo… rotaciones necesarias, migraciones…”).
Ejecutado con backup previo, rollback identificado y smoke posterior.

### Commits y push
- `15336abc` — QA funcional admin (kiosko QR, God trpc/SQL, lealtad real, reservas CRUD,
  enlaces/navegación), + migración `0060_reservations_legacy_nullable.sql`.
- `574777de`, `54bce3a6`, `2d63d153` — rotación de clave admin de impresos/GTM a
  `IMPRESOS_ADMIN_SECRET` server-side, guard de persistencia y fix de Chromium por
  arquitectura. `main` en `origin` = `2d63d153`.
- `6d07c0ef` + `7ba601b3` — fix app: la bandeja de notificaciones ya no marca todo como leído
  al abrir ni por visitar la ruta destino (`AutoReadNotifications` eliminado); solo se marca
  leída al tocar una notificación o al pulsar “Leer todo”.
- `baeab607` — `apps/pos/public/sw.js` regenerado desde `pnpm --filter @rabbitty/pos build`
  (Serwist; `src/sw.ts` sin cambios) y commiteado; no requirió deploy de `apps/pos`.
- `ce9b6b94` — novedad `2026-12-26-panel-renovado-y-mejoras` publicada en `/updates`,
  con notificación in-app/push (8 in-app SENT; 2 APNs PROVIDER_ACCEPTED; 0 suscriptores).

### Backups previos (producción)
- Backup S3 fresco (`GET /api/cron/db-backup?db=all`): `db/restaurant/6h/2026-12-26T18.dump`
  y `db/core/6h/2026-12-26T18.dump` (2,797,080 bytes c/u).
- Copia local privada del dump de producción:
  `~/.local/share/rabbitty-backups/prod-pre-deploy-20261226-restaurant.dump`.
- Restore drill local desde ese dump: OK (202 tablas; conteos usuarios=9, negocios=4,
  restaurantes=4, sucursales=6, menú=273, órdenes=407, order_items=677).
- Respaldo SQL de las 36 reservas legacy antes de borrarlas:
  `~/.local/share/rabbitty-backups/prod-pre-deploy-20261226-reservations-legacy.sql`.
- Conteos previos en `~/.local/share/rabbitty-backups/prod-pre-deploy-20261226-counts.json`.

### Deployments
| Capa | Deployment nuevo (live) | Rollback disponible |
|---|---|---|
| Admin Railway | `c0677ec9-6b60-4a02-94b5-52d33de94a27` — SUCCESS, `https://admin.rabbitty.me` | imagen/deployment anterior `301d86f5-3f0e-4d76-8d6e-3ceb688a7ee0` (redeploy desde Railway dashboard/GraphQL `deploymentRedeploy`; verificar `/api/health?strict=1`) |
| App Vercel | `dpl_ACtV5X6iPobaABARXKJ2GoPGm17w` — alias `app.rabbitty.me`, commit `7ba601b` (fix notificaciones: sin auto-lectura al abrir ni por ruta) | `dpl_5rU1RhRqY3EznSo8e1tT1kupivd2`, `dpl_EbrotTFJNLdAUu18Gfaa9XAbWrkh` (portal v2), `dpl_ACxxhZEG165tChVYPyrZZPXbSemd` |
| Landing Vercel | `dpl_DXxqPuUCwtDZ1qxUbKiwHqYnW6S9` — alias `www.rabbitty.me`, commit `2d63d15` | `dpl_3SoweL9K7tqLkKn8pUbh3zKWZ3qG` (o `npx vercel rollback --scope deltoros-projects`) |

- Admin predeploy corrió migraciones + `schema-guard` (restaurant y core) → OK;
  `0060_reservations_legacy_nullable.sql` registrada en `_sql_migrations`.
- `NEXT_PUBLIC_ADMIN_URL=https://admin.rabbitty.me` agregado al env de producción de
  `telegram-miniapp` en Vercel antes del build prebuilt.
- `OPS_READONLY_TOKEN` generado y configurado en Railway `rabbitty-admin` production
  (guardado localmente en `~/.local/share/rabbitty-backups/ops-readonly-token.txt`,
  permisos 600). `GET /api/internal/ops-status` → 200 `readonly:true`, `status:warn`,
  0 críticos; sin token → 401.
- Landing: `CORE_DATABASE_URL` de producción actualizado en Vercel (estaba caído y
  `/impresos` usaba fallback), `IMPRESOS_ADMIN_SECRET` nuevo (guardado localmente en
  `~/.local/share/rabbitty-backups/impresos-admin-key.txt`, permisos 600). La clave
  vieja `rabbitty_admin_authorized_gtm_2026` ya no existe en el código y responde 401.
  PDF de impresos verificado 200 (`application/pdf`, 494 KB) con Chromium arch-aware.

### Datos aplicados en producción (con backup previo)
- `restaurants.analyticsProEnabled = true` → UPDATE 4 (626 CAFE, Bull Box,
  Demo Lead Café, Ka13).
- Reservas legacy mock (`branchId IS NULL AND reservationTime IS NULL`) → DELETE 36;
  `reservations` queda en 0 filas.
- `users` id `f1a46349-79d8-48ea-92e8-8a85d228b285` (`mardelbull`) email →
  `mistaco@protonmail.com` (UPDATE 1; no existía duplicado).

### Verificación post-deploy
- Smoke `scripts/smoke-deploy.sh` → **SMOKE OK** (landing, app, admin).
- `/api/health` app → 200 commit `15336ab`; `/api/health?strict=1` admin → 200;
  landing `/`, `/impresos`, `/gtm-plan` → 200.
- KB Bunzy re-seed `POST /api/bunzy/kb {action:"seed-support"}` → 200 `ok:true`,
  `seeded:7`, total 64/64 con embedding, check semántico OK (score 0.816).
- `scripts/vigia-check.mjs` → rc=0, `ok:true`, 0 críticos, 2 warnings conocidos.
- Observación 2 min: app/admin health 200 estable; logs recientes Railway sin errores.
- Headers admin: `X-Frame-Options: SAMEORIGIN` + CSP `frame-ancestors 'self'`.
- Landing prueba funcional: clave vieja rechazada (401/UI), nueva aceptada (200/UI),
  sesión QR POST 200, `/api/affiliates` devuelve negocios reales de Neon prod.

### Pendientes que siguen fuera de este deploy
- Push nativo / cámara / QR físico (decisión de Marco).
- Rabbitty Pay live: validar onboarding Express, webhooks Connect y cobro live mínimo
  controlado cuando Marco lo apruebe.
- Suite Maestro iOS 16 flujos: se intentó re-ejecutar tras el deploy en el simulador
  iPhone 17 Pro (app staging `localhost:3100`), pero el driver XCUITest de Maestro no
  arrancó (`iOS driver not ready in time` dos veces, incluso con timeout 240 s). No se
  modificó código por esto; queda pendiente reintentar con Xcode/simulador limpio.
- Notificación de novedad verificada en prod: `/updates` GENERAL y BUSINESS muestran el
  post; `notifications` in-app 8/8 (todos los usuarios no-sandbox), APNs aceptado en los
  2 dispositivos iOS activos; 6 usuarios sin dispositivo push quedan en reintento normal
  del outbox (su in-app ya está entregado).
- Entrega privada de `ops-readonly-token.txt` e `impresos-admin-key.txt` al vigía/Marco;
  no commitear valores.

## Deploy 2026-12-26 (tarde) — acceso de negocio, OTP y distancia inicial

Commit `67c8e891` (push a `origin/main`).

- **Admin (Railway):** `rabbitty-admin`, deployment
  `bf8df37e-95da-40c2-a0c8-7b4b8fcc6266`, estado Online; `/api/health?strict=1`
  200 core+restaurant OK. Fix de `lat/lng` ausentes en
  `/api/internal/reads?kind=bunz`: sin coordenadas el label queda `Cerca` (antes
  `11599.7 km`); con coordenadas reales calcula km.
- **App (Vercel):** `dpl_5xMGesVQKphwGPM4wEMEZEJ7dMoq`, alias `app.rabbitty.me`,
  health `commit:"67c8e89"` OK, smoke OK. Rollback anterior:
  `dpl_4qEvTzLRwyL7NUt3YjWxwoDZGaRY`.
- `/business` sin sesión redirige a `/business/login` (verificado con Playwright:
  título “Acceso de negocio” y selector de canal para correo); en nativo sigue
  bloqueado por el layout de `/business` (Apple 2.1/3.1.1).
- OTP: onboarding usa `data.message`; `otp/send` busca Telegram por correo;
  WhatsApp no se ofrece (sin proveedor configurado).
- Pendiente de pruebas físicas: envío real de OTP por cada canal con usuario de
  prueba y captura en dispositivo nativo.

## Deploy 2026-12-26 (noche) — Bunzy omnicanal, WhatsApp, plantillas, legal y SEO/GEO/AEO

Commit `805c0df5` (push a `origin/main`).

- **App (Vercel):** `dpl_G2SHi6sJ1m6JYP7Xh6GQF3Fg9afa`, alias `app.rabbitty.me`, health `commit:"805c0df"` OK, smoke OK. Rollback anterior: `dpl_5xMGesVQKphwGPM4wEMEZEJ7dMoq`.
- **Landing (Vercel):** `dpl_AoUhDeQNJ94P92A1HbygkxnUGqf3`, alias `www.rabbitty.me`, `/` y `/impresos` 200. Rollback anterior: `dpl_DXxqPuUCwtDZ1qxUbKiwHqYnW6S9`.
- **Admin (Railway):** `rabbitty-admin`, deployment `31d3b723-9382-4976-b938-163de1970955`, Online; `/api/health?strict=1` 200.
- **Verificación post-deploy:**
  - `/privacy`, `/privacy#terminos`, `/terms` (redirect) y `/data-deletion` → 200.
  - `/robots.txt`, `/llms.txt`, `/sitemap.xml` → 200.
  - Meta webhook handshake con `WHATSAPP_VERIFY_TOKEN` → 200; token incorrecto → 403.
  - SignalWire voice webhook con `?secret=` → 200 con `<Gather>`; sin secreto → 403.
  - `/api/bunzy/public` responde 400 sin mensaje (ruta activa).
  - `/api/auth/otp/config` sigue `whatsapp:false` hasta cargar `WHATSAPP_ACCESS_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID`.
- **Variables aplicadas:** `WHATSAPP_APP_SECRET` (app), `NEXT_PUBLIC_WHATSAPP_NUMBER` (landing); tokens generados en `~/.local/share/rabbitty-backups/whatsapp-env.txt` (600, no commitear).
- **Pendiente de Meta:** `WHATSAPP_ACCESS_TOKEN` (System User), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_BUSINESS_ACCOUNT_ID`, y configurar Voice Webhook de SignalWire + webhook de Meta.

## Deploy 2026-12-28 — WhatsApp/Bunzy, GSC, medición y atribución

- **App (Vercel):** `dpl_6RfmBzp5r8ALm6PCvfrtQKaoUUS1`, commit `663699b`, alias `app.rabbitty.me`, health OK. Incluye formato limpio de respuestas WhatsApp/Bunzy y gating OTP; `/api/auth/otp/config` → `whatsapp:true` (`rabbitty_otp` y `rabbitty_invita_amigos` APPROVED; 11 plantillas PENDING).
- **Landing (Vercel):** `dpl_HdokYRu9NQxgAWDpbXkpWgBZRJVh`, commit `599cca27`, alias `www.rabbitty.me`, `/` y `/impresos` 200. Incluye GTM/GA4/Ads opcionales, `AttributionCapture` (UTM/gclid en sessionStorage), eventos first-party `funnel:apply:*` / `funnel:welcome:*` en `qr_telemetry_events`, y tracking `/bunzy` + `/wa`.
- **Admin (Railway):** `rabbitty-admin`, deployment `dc770c33-0735-4194-bba1-28bef4322c0e`, Online. Redeploy para tomar `GSC_SERVICE_ACCOUNT_JSON_BASE64` y `GSC_SITE_URL=sc-domain:rabbitty.me` (`--skip-deploys` previo).
- **Verificación post-deploy:**
  - `GET /api/ops/gsc` con `CRON_SECRET` (valor de Railway production) → 200 `ok:true`, `configured:true`, `siteUrl: sc-domain:rabbitty.me`, periodo 2026-12-20..2026-12-26 (sin datos aún: clics 0 / impresiones 0, normal en propiedad nueva).
  - `GET /api/internal/ops-status` con `x-ops-token` → 20/20 invariantes OK, 0 warn, 0 críticos.
  - GSC service account `rabbitty@rabbitty-business.iam.gserviceaccount.com` verificada como owner vía Site Verification API + TXT (workaround bug Google “email not found”); `webmasters.sites.list` → `siteOwner`, `searchAnalytics.query` → 200.
- **Nota operativa:** el `CRON_SECRET` de `apps/admin/.env.local` NO coincide con el de Railway production; para pruebas manuales usar el valor de Railway sin imprimirlo.
- **Pendiente para Ads:** IDs reales (`NEXT_PUBLIC_GTM_ID` o `NEXT_PUBLIC_GA4_ID` + `NEXT_PUBLIC_GOOGLE_ADS_ID` + labels `LEAD`/`APPLY`) en Vercel landing; estrategia documentada en `Docs/OPS/ESTRATEGIA-ADS-Y-MEDICION.md`.

## Deploy 2026-12-28 (cierre) — Gate de Ads pagados y SEO canónicals

- **Admin (Railway):** `rabbitty-admin`, deployment `b91fb633-31e8-47c7-87e6-bc4a0d7b874e` (commit `6c871527`), Online. Nuevo gate de Ads (`ads-readiness.ts`): informe semanal + endpoint `GET /api/ops/ads-readiness` + aviso Telegram/correo una vez cada 30 días cuando se cumplen umbrales (15 afiliados activos, 250 Rabbititters activos 30 d, 100 pedidos 30 d; configurables con `ADS_GATE_MIN_*`). Estado actual: **EN ESPERA** (1/15 afiliados, 3/250 Rabbititters, 157/100 pedidos). No activa pauta.
- **Landing (Vercel):** `dpl_Ap4pHhJgtYPTjuZid96VTwUZDpLD` (luego redeploy menor por sitemap), canonicals propios en `https://www.rabbitty.me` para todas las páginas indexables, títulos sin sufijo duplicado, sitemap sin `/terms` (redirige) ni `/roadmap` (noindex), `llms.txt` con URLs `www`.
- **GSC:** sitemap `https://www.rabbitty.me/sitemap.xml` enviado (204); indexadas: `/`, `/negocios`, `/download`, `/support`, `/impresos`, `/whitepaper`, `626cafe.rabbitty.me`; pendientes de indexar: `/updates`, `/legal`, `/privacy`, `/data-deletion`, `/contrato` (solicitar indexación manual en GSC).

# Plan de deploy, rollback y Go-Live — Rabbitty

> **Estado: PLAN PREPARADO — NADA DESPLEGADO NI PUSHED.**
> Fecha: 2026-12-25. Regla dura: no se hace `git push` ni deploy hasta que
> Marco lo autorice explícitamente en el turno (p. ej. “dale al deploy”).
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
| Maestro iOS flujos `01`→`13` | 13/13 `rc=0` |
| Maestro iOS flujos `14`→`16` (perfil, deseos, chat Bunzy) | 3/3 `rc=0` |
| Suite API completa (`@rabbitty/api test`) | 48 archivos passed, 1 skipped · 383 tests passed, 4 skipped |
| Typecheck `@rabbitty/api`, `apps/admin`, `telegram-miniapp`, `apps/pos` | OK (tras actualización de dependencias) |
| Build producción `telegram-miniapp` staging | OK |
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
   Rabbitter); plan y requisitos en `PLAN-PRUEBAS-FISICAS-PUSH-Y-CAMARA.md`.
2. **Rabbitty Pay producción:** llaves live ya existen; validar en deploy
   onboarding real Express, webhooks Connect productivos y un cobro live mínimo
   controlado; en iOS el gesto final “Swipe para pagar” no está automatizado.
3. **App consumidor (automatización pendiente por device/seed):** membresías
   compra/renovación, redención real de cupones, transferencia de Bunz, ratings,
   OTP/SMS real, Android/iPad/TMA. (Deseos, referidos, historial, logros,
   seguridad y chat Bunzy ya tienen flujo Maestro.)
4. **Producción / deploy (pendiente de autorización explícita):**
   - push a GitHub y deploy admin (Railway) + app (Vercel prebuilt);
   - configurar `OPS_READONLY_TOKEN` en Railway `rabbitty-admin` y entregar al
     vigía el `HANDOFF-VIGIA-24-7.md`;
   - confirmar secrets de workflows (`CRON_SECRET`, `ADMIN_APP_URL`) y que
     `CI`, `Ops Health Invariants` y `Database Backups` estén verdes;
   - aplicar email `mardelbull` → `mistaco@protonmail.com` (solo si se confirma);
   - restaurar drill con el último dump S3 de producción en local (mismo script
     con `RESTORE_DUMP_FILE`);
   - smoke post-deploy y revisar logs 10–15 min.
5. **Moderados de dependencias:** 15 moderate/4 low restantes (dev/build o
   transitivas); actualizar en sprint con regresión, sin auto-fix masivo.
6. **Onboarding Stripe UI** del portal y equipo/sucursales si se requieren.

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

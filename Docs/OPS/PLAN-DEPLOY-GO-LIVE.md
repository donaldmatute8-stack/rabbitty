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
- Cambios de esta pasada (pendientes de commit al cierre): Fase 0 portal
  (Clientes API/página, Configuración datos/horario/Rabbitty Pay/PIN, guards,
  `BusinessBottomNav`), fixes de arquitectura (servicio `businessClients`,
  mantenimiento) y limpieza `orders.bunzPaid` sin write extra.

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
| Suite API completa (`@rabbitty/api test`) | 48 archivos passed, 1 skipped · 383 tests passed, 4 skipped |
| Typecheck `@rabbitty/api`, `apps/admin` | OK |
| Build producción `telegram-miniapp` staging | OK |
| Schema guard staging (`restaurant` y `core`) | OK, sin desajustes |
| Portal Fase 0 (Playwright móvil/escritorio) | 200 en rutas; guards, nav, Clientes/Settings OK |
| A11y/carga smoke portal | Sin overflow horizontal; Clientes/Settings 0 labels faltantes; pendientes visuales en dashboard/offers/orders (ver plan UX) |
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
- **App iOS:** 13 flujos Maestro (login, home, notificaciones, negocio/menú,
  perfil, escaneo, pedido/checkout + cancelación, wallet, wishlist, settings,
  mapa, membresías/cupones, pago con Bunz).
- **Pagos/Bunz:** caja + POS admin, pago con Bunz, Rabbitty Pay sandbox
  (`setup`/`verify` y webhook con firma/replay + reconciliación), A+B tope 40 %,
  campañas rechazadas > tope, libros, obligaciones, MCCE shadow, snapshot ciclo,
  notificaciones/outbox.
- **Portal negocio:** Fase 0 funcional (nav móvil propia, guards, Clientes,
  Configuración datos/horario/Rabbitty Pay/PIN, fixes de pedidos/libro/tasa).
- **Calidad:** suite API 383 tests, typechecks, build staging, schema-guard,
  Playwright rutas/interacciones, smoke de carga 25 concurrentes sin fallos.

### Bloqueantes/decisiones que siguen abiertos para decir “listo para escalar”
1. **Push nativo real y cámara/QR físico** sin probar (dejados al último por
   decisión de Marco; antes de release hay que probarlos o feature-flag).
2. **Rabbitty Pay producción:** validar llaves live, onboarding real Express,
   webhooks Connect productivos y un cobro live mínimo controlado; en iOS el
   gesto final “Swipe para pagar” no está automatizado con Maestro.
3. **Portal visual/UX:** plan de rediseño iniciado (nav/Clientes/Settings);
   falta completar el sistema visual y pantallas restantes; Clientes ya tiene
   backend, Settings cubre datos/horario/PIN/Rabbitty Pay; faltan onboarding
   Stripe UI, equipo/sucursales si se requieren.
4. **App consumidor:** membresías compra/renovación, cupones/QR, deseos,
   referidos, transferencias, ratings, chat/Bunzy, login real OTP/SMS,
   deep links, eliminación de cuenta, offline/errores, Android/iPad/TMA.
5. **Operación/escala:** monitoreo/alertas, backups/restore drill, pruebas de
   carga/stress, auditoría de seguridad, accesibilidad final, rollback probado.
6. **Producción:** push/deploy pendientes de autorización; dato `mardelbull`
   pendiente de aplicar en prod; smoke y monitoreo post-deploy.

**Veredicto:** listo para staging/demo interna y para iniciar el deploy
controlado cuando Marco lo autorice; **aún no** para declarar “listo para
usuarios y escalar” sin cerrar 1–5 y ejecutar el deploy + smoke.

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

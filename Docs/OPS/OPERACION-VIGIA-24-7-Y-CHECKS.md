# Operación, vigía 24/7 y checks de escala — estado y accesos

> Fecha: 2026-12-25. Enfoque **sin servicios pagos** (sin Sentry ni APM pago).
> Producción no se tocó en esta pasada; deploy/Go pendiente de autorización.

## 1. Lo que ya existe y funciona

| Pieza | Dónde | Estado |
|---|---|---|
| Health público | App `/api/health`; Admin `/api/health?strict=1` (503 si DB falla) | Funcionando; `strict=1` valida ambas bases |
| Invariantes operativos | `apps/admin/src/lib/ops-health.ts` + scheduler in-process cada 15 min (60 fuera de horario) | Activo en admin; cubre DB, app config, backups, caja/cobros, outbox, ledger, tienda, 2FA, Telegram, etc. |
| Alertas / informe semanal | `ops-health.ts` + `ops-reports.ts` + `ops-telegram.ts` (`@RabbittyOps_Bot`) | Configurado en prod vía env (`RABBITTYOPS_TELEGRAM_BOT_TOKEN`, `GOD_TELEGRAM_CHAT_ID`, `RESEND_API_KEY`) |
| Cron GitHub Actions | `.github/workflows/ops-health-cron.yml` (15 min), `db-backup-cron.yml` (cada 6 h), `ci.yml` y ~25 crons de negocio | Gratis en repo público; requieren secrets `CRON_SECRET` y `ADMIN_APP_URL` |
| Respaldos | `apps/admin/src/lib/db-backup.ts` (`pg_dump -Fc` → S3-compatible, verifica `PGDMP`, retención 7d/30d/12m) + `/api/cron/db-backup` (`?check=1` diagnóstico) | Implementado; producción depende de `BACKUP_S3_*` y workflow |
| Auto-rollback | `ops-scheduler.ts` (rollback automático de deploy si DB cae tras despliegue) | Implementado |
| Lectura para vigía | **Nuevo** `GET /api/internal/ops-status` en admin, read-only, token `OPS_READONLY_TOKEN` (`x-ops-token`) | Implementado local; requiere env en prod al deploy |
| Script vigía | **Nuevo** `scripts/vigia-check.mjs` | Probado local |
| Restore drill | **Nuevo** `scripts/restore-drill.mjs` | Probado: 202 tablas restauradas a Postgres local, conteos idénticos |
| Carga smoke | **Nuevo** `scripts/load-smoke.mjs` (sin k6, solo Node) | Probado local: 20 concurrencia, 8 s, 18,658 req, 0 errores |
| Auditoría seguridad | **Nuevo** `scripts/security-audit.mjs` | Probado; hallazgos de dependencias abajo |
| Accesibilidad continua | **Nuevo** `scripts/portal-smoke.mjs` (a11y incluida) | Probado: `a11yFailures: []` |
| Integridad de navegación Admin | **Nuevo** `scripts/admin-nav-check.mjs` | Probado: 70 hrefs internos + 40 comandos, 0 rutas rotas; POS/staff/terminales presentes |
| Integridad de guías/Bunzy | **Nuevo** `scripts/guides-check.mjs` | Probado: 38 guías Academy = 37 en índice Bunzy; 0 duplicados |
| Suite E2E app | Maestro iOS `01`→`16` | **16/16 `rc=0`** (suite completa) |
| Auditoría de sitio estática | `scripts/audit-site` (sirve bundle read-only con Basic Auth/token) | Existe; para compartir reportes sin acceso a DB |

## 2. Resultados de los checks de esta pasada (staging/local)

### Vigía (`scripts/vigia-check.mjs`) — local ok
- App `:3100` 200/ok, Admin `:3200` 200/ok, invariantes 200; **0 críticos**, 14 ok, 6 warn.
- Warnings de **staging local** (esperados por entorno, no de producción):
  - `ledger_gap_7d`: 4 órdenes de staging con Bunz sin asiento (datos/entorno de prueba).
  - `admin_2fa`: admins de tenant sin gate 2FA (solo God Admin tiene).
  - `telegram_bot`: en staging local se vació el token para aislar; en prod está configurado.
  - `admin_totp_missing`: `mistaco@protonmail.com` (por diseño no es God Admin).
  - `maintenance_age_hours`: último mantenimiento hace 37 h (local no corre el cron).
  - `notifications_backlog`: 43 en cola (datos de staging; en prod el worker debe estar activo).
- **Acción al deploy:** configurar `OPS_READONLY_TOKEN` en Railway admin y verificar que
  `ops-health-cron`/`db-backup-cron` estén verdes en GitHub Actions y lleguen alertas al bot.

### Restore drill (`scripts/restore-drill.mjs`)
- Fuente: rama Neon `staging` (`RESTORE_SOURCE_URL`); dump `pg_dump -Fc`: 3.36 MB en 96 s.
- Restore a base scratch local: **202 tablas**, 2.1 s; `restoreExit=1` por 12 warnings
  no bloqueantes de extensiones/ACL; `ok=true` porque tablas y conteos cuadran.
- Conteos idénticos fuente vs restore: `users=9`, `ownedBusinesses=6`, `restaurants=6`,
  `branches=8`, `menu_items=480`, `orders=418`, `order_items=681`; base scratch borrada.
- **Próximo drill productivo:** bajar el último dump del bucket S3 (`db/restaurant/6h/...`)
  y correr `RESTORE_DUMP_FILE=<archivo> node scripts/restore-drill.mjs` en local; nunca
  restaurar sobre producción sin plan aprobado.

### Carga smoke (`scripts/load-smoke.mjs`)
- 2 URLs locales (`/` y `/api/health`), concurrencia 20, 8.2 s: **18,658 requests, 0 errores**,
  RPS 2,275, p50 4.2 ms, p95 6.5 ms, p99 224 ms, max 543 ms.
- Es prueba de humo local, **no** reemplaza stress test de capacidad real; el script se
  niega a correr contra hosts remotos sin `--allow-remote` para no estresar producción.

### Auditoría de seguridad (`scripts/security-audit.mjs`)
- **0 archivos sensibles versionados, 0 patrones de secreto** (`sk_live_`, `whsec_`, llaves
  privadas, tokens) en archivos tracked.
- **Brechas corregidas (high/critical → 0):**
  - `overrides` actualizados: `axios ^1.23.0`, `zod 4.6.7`, `websocket-driver 0.8.3`,
    `tar 8.2.1` (antes 1.20.0 / 3.25.76 / 0.8.2 / 7.5.24).
  - Dependencias directas: `axios ^1.23.0` (telegram-miniapp), `zod ^4.6.7`
    (telegram-miniapp y `packages/api`).
  - `cheerio` eliminado de `packages/api` y `apps/admin`; el import de menú UberEats
    (`importUberEatsMenu` en `packages/api/src/routers/admin.ts`) se reescribió con
    extracción JSON‑LD + fallback HTML sin dependencias (eliminaba también los
    overrides `domutils`/`parse5`, que rompían cheerio al actualizarlos).
  - Ajustes de tipos Zod 4: `z.record(z.any())`/`z.record(z.unknown())` →
    `z.record(z.string(), ...)` en `notifications.ts`, `fastapi-bridge.ts` y
    `telegram-miniapp/src/app/api/business/campaigns/route.ts`.
- **Estado final (`pnpm audit`):** **0 critical, 0 high, 15 moderate, 4 low** (total);
  en `--prod`: 0 high/critical, 13 moderate, 3 low. Módulos moderados restantes:
  `baseline-browser-mapping`, `brace-expansion`, `cron-parser`, `esbuild`,
  `fast-xml-parser`, `glob`, `minimatch`, `postcss-selector-parser`, `uuid` (dev/build
  o transitivas sin exploit directo; no se hizo auto-fix masivo).
- **Verificado tras el cambio:** `pnpm install` ok; typechecks `@rabbitty/api`,
  `apps/admin`, `telegram-miniapp` y `apps/pos` OK; suite API 383 passed/4 skipped;
  build producción `telegram-miniapp` OK; `security-audit.mjs` rc=0.
- No usar Sentry ni herramientas pagas; este script + CI + ops-health cubren lo gratuito.

### Accesibilidad continua
- `portal-smoke.mjs` falla si hay inputs sin label, botones sin nombre, overflow horizontal
  o texto <12 px; resultado actual: 0 fallos, 0 targets pequeños, minFont 12 px.
- Recomendado correrlo antes de cada release del portal (y extenderlo cuando se rediseñe
  la app consumidor/admin).

### Integridad Admin, guías y Bunzy (nuevo)
- `node scripts/admin-nav-check.mjs` → rc=0: 70 hrefs internos del sidebar y 40
  comandos del Command Menu resuelven a páginas reales; entradas críticas
  (`/pos`, `/kiosk`, `/comandero`, `/kitchen`, `/staff`, `/staff/shifts`,
  `/settings/terminals`, `/menu`, `/money`, `/reports/audit`, `/cash-shifts`,
  `/inventory`, `/memberships`, `/loyalty`, `/academy`, `/operations-manual`)
  presentes y accesos por rol POS/KITCHEN intactos.
- `node scripts/guides-check.mjs` → rc=0: 38 guías Academy sincronizadas con
  `ADMIN_GUIDE_INDEX` de Bunzy, 0 rutas rotas, 38 FAQs + 26 docs (64 chunks KB).
- Bunzy Co-Pilot recibe `BUNZY_SYSTEM_DIRECTORY` (módulos + guías + docs) en su
  prompt; el drawer muestra enlaces clicables y soporta
  `/?chat=bunzy&ask=...`.
- **Acción al deploy:** re-seed del KB de Bunzy (`seed-support`) por cambios en
  FAQs/docs; documentado en `PLAN-DEPLOY-GO-LIVE.md`.

## 3. Accesos y llaves para tu vigía 24/7

> **Documento exportable listo para entregar al vigía:**
> [`HANDOFF-VIGIA-24-7.md`](./HANDOFF-VIGIA-24-7.md) (autocontenido: variables,
> comandos, salida, frecuencia, escalamiento y qué NO darle).

### Darle (mínimo privilegio)
| Dato | Uso | Nota |
|---|---|---|
| `OPS_READONLY_TOKEN` (env nueva en admin) | `GET https://admin.rabbitty.me/api/internal/ops-status` con header `x-ops-token` | Read-only, sin efectos; **configurar en Railway al deploy** |
| URLs públicas `https://app.rabbitty.me/api/health` y `https://admin.rabbitty.me/api/health?strict=1` | Chequeo de vida | Sin llave |
| `scripts/vigia-check.mjs` (repo read) | Ejecuta el chequeo y devuelve JSON/exit code | Solo requiere Node 20+; sin dependencias |
| Opcional: GitHub fine-grained PAT solo lectura de Actions/Contents | Ver estado de workflows/crons | No puede leer secrets de Actions |
| Opcional: Vercel/Railway **read-only** token | Ver deployments/logs | No dar tokens de escritura/deploy |
| Acceso al chat/alertas de Telegram del bot ops | Recibir avisos | No compartir el token del bot |

### NO darle
- `CORE_DATABASE_URL` / `RESTAURANT_DATABASE_URL` / `MIGRATE_*` (credenciales DB).
- `CRON_SECRET` (puede disparar crons/acciones), `RABBITTY_API_SECRET`, `AUTH_SECRET`,
  secretos Stripe live, llaves Apple/APNs, tokens Vercel/Railway de escritura.
- Variables de negocio sensibles; para investigaciones puntuales se hace por el admin/runbook.

### Comando que puede correr el vigía
```bash
VIGIA_APP_URL=https://app.rabbitty.me \
VIGIA_ADMIN_URL=https://admin.rabbitty.me \
VIGIA_OPS_TOKEN=<OPS_READONLY_TOKEN> \
node scripts/vigia-check.mjs
```
- Exit 0 si app/admin/invariantes están ok/warn; exit 1 si falla un health o hay invariante crítico.
- Puede correr cada 1–5 min desde cron/launchd/agente gratuito; el script no imprime tokens.

### Envs de producción a verificar/agregar en el deploy
- **Nueva:** `OPS_READONLY_TOKEN` en `rabbitty-admin` (Railway).
- **Existentes a confirmar:** `RABBITTY_MINIAPP_URL=https://app.rabbitty.me`,
  `CRON_SECRET`, `RATING_INTERNAL_SECRET`, `BACKUP_S3_ENDPOINT/BUCKET/ACCESS_KEY_ID/SECRET_ACCESS_KEY`,
  `RABBITTYOPS_TELEGRAM_BOT_TOKEN`, `GOD_TELEGRAM_CHAT_ID`, `RESEND_API_KEY`.
- GitHub Actions secrets: `CRON_SECRET` y `ADMIN_APP_URL` para `ops-health-cron` y `db-backup-cron`.

## 4. Qué falta para dejar operación “lista y mantenida”

1. Configurar `OPS_READONLY_TOKEN` en producción (al autorizar deploy) y pasarle
   `vigia-check.mjs` al vigía 24/7.
2. Verificar en GitHub Actions que `CI`, `Ops Health Invariants`, `Database Backups`
   estén verdes y con secrets; revisar alertas reales del bot ops en producción.
3. Ejecutar un restore drill **desde el último dump S3 de producción** en local (mismo
   script con `RESTORE_DUMP_FILE`) y documentar fecha/resultado.
4. Revisar periódicamente los moderados restantes (15 moderate/4 low; 0 high/critical)
   y actualizarlos en un sprint con regresión, sin auto-fix masivo.
5. Mantener `scripts/portal-smoke.mjs` + `scripts/load-smoke.mjs` como pre-release;
   ampliar a app consumidor/admin cuando se rediseñen.
6. Revisar los 6 warnings de invariantes en producción tras deploy (no confundir con
   staging, donde varios son esperados por entorno local).
7. Ampliar flujos Maestro a lo que falta por requerir device/seed pago: membresías
   compra/renovación, redención real de cupones, transferencia de Bunz, ratings,
   OTP/SMS real, Android/iPad/TMA.

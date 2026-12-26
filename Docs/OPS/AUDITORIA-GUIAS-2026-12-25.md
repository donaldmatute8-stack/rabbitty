# Auditoría y extensión de guías + aprovisionamiento de Bunzy

> Fecha: 2026-12-25. Alcance: guías del Admin, del Portal de Negocio, centro de
> ayuda de la app y conocimiento de Bunzy. Sin servicios pagos.

## 1. Inventario revisado (antes)

| Fuente | Ubicación | Cantidad antes | Observación |
|---|---|---|---|
| Guías del Admin (Academy) | `apps/admin/src/app/(dashboard)/academy/page.tsx` | 31 guías (12 admin, 9 pos, 6 marketing, 4 phygital, 1 all) | Buscador inexistente; sin deep link; sin enlace al módulo; sin botón a Bunzy; 1 FAQ desactualizada |
| Manual operativo | `apps/admin/src/app/(dashboard)/operations-manual/page.tsx` | 7 pestañas (caja, POS, kiosko, comandero, KDS, Bunz, FAQ) | Imprimible; denso pero correcto; cubre operación diaria |
| Guías internas | `DOCS/GUIAS/` | 2 documentos (accesos/alta y empleados/terminales) | Sin índice; no enlazadas desde Academy |
| Centro de ayuda app | `telegram-miniapp/src/lib/support-content.ts` | 35 FAQs + 24 documentos = 59 chunks KB | FAQ de mapa del Admin desactualizada (hablaba de 4 pilares y rutas viejas) |
| Bunzy Co-Pilot (Admin) | `packages/api/src/routers/bunzy.ts` + drawer en `DashboardClientWrapper.tsx` | Prompt operativo sin índice de módulos/enlaces | No sabía IDs de guías ni rutas exactas; respuestas en texto plano sin links clicables |

Otros documentos revisados (no son guías de usuario final): `Docs/OPS/*` (runbooks
internos), `Docs/ADMIN-HIDDEN-FEATURES.md`, `Docs/ACTUALIZACION-GUIAS-Y-CAPACIDAD-DINAMICA-2026-11-07.md`.

## 2. Hallazgos y decisiones

1. **Duplicación controlada**: empleados/terminales/accesos existen en Academy,
   en `DOCS/GUIAS` y en `support-content.ts`. Se mantiene la duplicación porque
   sirven audiencias distintas (Admin UI, documentación interna, KB de la app);
   se añadió un índice en `DOCS/GUIAS/README.md` y enlaces cruzados.
2. **Faltantes de cobertura en Academy**: no había guía del Portal `/business`,
   primeros pasos, Rabbitty Pay/Stripe Connect, CFDI/PAC, conciliaciones/libro
   Bunz ni de Bunzy/ayuda. Se agregaron 6 guías (31 → 37).
3. **Navegación poco intuitiva**: Academy no tenía búsqueda, deep link ni forma
   de abrir el módulo relacionado. Se agregó buscador, filtros con “Limpiar
   filtros”, deep link `/academy?guide=<id>`, botón “Abrir módulo”, “Preguntar
   a Bunzy” (`/?chat=bunzy&ask=...`) y “Copiar enlace”.
4. **FAQ desactualizada**: “¿Dónde encuentro cada función en el Admin?” listaba
   4 pilares y rutas viejas (`/customers`, `/campaigns`). Se actualizó a los 5
   pilares actuales + Marketing Studio + God Mode + Command Menu + Bunzy.
5. **Bunzy sin directorio**: no conocía IDs de guías ni rutas; no podía dar
   enlaces. Se creó `packages/api/src/services/bunzySystemDirectory.ts` con 74
   módulos agrupados, 37 guías con `path=/academy?guide=<id>` y 7 enlaces de
   documentación; se inyecta en el system prompt de `bunzy.chat`. El drawer de
   Bunzy ahora vuelve clicables rutas/URLs en respuestas, agrega bloque “Guías y
   documentación” y soporta `/?chat=bunzy&ask=...`.
6. **App/FAQ sin Portal ni Bunzy/Stripe**: se agregaron 3 FAQs (Portal
   `/business` vs Admin, Bunzy en el Admin, Rabbitty Pay/Stripe Connect) y 2
   documentos (mapa del Admin/Portal/ayuda; guías extendidas y Bunzy) = 64
   chunks KB. Requiere re-seed post-deploy (`POST /api/bunzy/kb seed-support`).

## 3. Cambios realizados

| Archivo | Cambio |
|---|---|
| `apps/admin/src/app/(dashboard)/academy/page.tsx` | +6 guías (mapa-admin, primeros-pasos, cobros-rabbitty-pay, facturacion-cfdi, conciliaciones-bunz, bunzy-copilot); buscador; deep link `?guide=`/`?q=`; botones “Abrir módulo”, “Preguntar a Bunzy”, “Copiar enlace”; fix render de bullets `**:` |
| `packages/api/src/services/bunzySystemDirectory.ts` | Nuevo: directorio canónico de módulos, guías y docs para Bunzy |
| `packages/api/src/routers/bunzy.ts` | Inyecta `BUNZY_SYSTEM_DIRECTORY` en el system prompt |
| `apps/admin/src/components/DashboardClientWrapper.tsx` | `?chat=bunzy&ask=...` abre drawer/tab Co-Pilot y prellena pregunta; links clicables en respuestas; bloque de guías/docs; quick link a Academy/Manual |
| `telegram-miniapp/src/lib/support-content.ts` | FAQ del Admin actualizada; +3 FAQs; +2 documentos (mapa/ayuda y guías/Bunzy) |
| `DOCS/GUIAS/README.md` | Índice de guías y fuentes canónicas |

## 4. Validación

- `node scripts/guides-check.mjs` — sincroniza IDs de Academy ↔ directorio de
  Bunzy, verifica que cada ruta exista en `apps/admin` y reporta conteos.
- `node scripts/admin-nav-check.mjs` — confirma entradas de sidebar/Command
  Menu y rutas críticas (`/pos`, `/staff`, `/staff/shifts`,
  `/settings/terminals`, `/kitchen`, `/comandero`, `/kiosk`).
- Typecheck API/admin/telegram-miniapp, suite API y build.
- **Re-seed al deploy:** `POST https://app.rabbitty.me/api/bunzy/kb` con header
  `x-bunzy-kb-secret` y `{"action":"seed-support"}`; validar con
  `scripts/bunzy-rag-smoke.mjs`.

## 5. Mantenimiento

- Al agregar una guía en Academy: añadir su entrada en `ADMIN_GUIDE_INDEX` de
  `bunzySystemDirectory.ts` (y su ruta en `GUIDE_ROUTES` si aplica). El script
  `guides-check.mjs` falla si se desincronizan.
- Al agregar/cambiar FAQs o docs en `support-content.ts`, re-seed del KB de Bunzy
  tras desplegar.

# Rollback de dependencias (producción)

**Estado bueno conocido:** commit `29d3f3a7` · admin desplegado en Railway con `SUCCESS` (2026-12-03 19:16 UTC) · app y landing en Vercel con el mismo commit.

Antes de cada paso de actualización:
1. Anota el commit actual: `git rev-parse --short HEAD`.
2. Corre `scripts/smoke-deploy.sh` y guarda la salida como línea base.
3. Actualiza **una sola app** por commit.
4. Build local + smoke local; después push.
5. Espera el deploy y vuelve a correr el smoke. Si algo falla, rollback (abajo) y no se sigue con el siguiente paso.

---

## Rollback por superficie

### Landing (`www.rabbitty.me`, Vercel)
1. Vercel → proyecto de la landing → **Deployments**.
2. Elige el deployment anterior con el commit bueno → **Promote to Production** (instantáneo, no reconstruye).
3. Verifica con `scripts/smoke-deploy.sh`.

### App (`app.rabbitty.me`, Vercel)
Mismo procedimiento en su proyecto de Vercel.

### Admin (`admin.rabbitty.me`, Railway)
1. Railway → servicio `rabbitty-admin` → **Deployments**.
2. El deployment anterior (commit bueno) → menú → **Redeploy**.
3. Verifica con `scripts/smoke-deploy.sh`.

### Último recurso (Git)
```bash
git revert --no-edit <sha-del-paso>   # revierte el commit y dispara rebuild
git push origin main
```
No usar `--force` sobre `main` salvo que el árbol esté limpio y se haya acordado; un force push reconstruye las tres superficies.

---

## Qué NO se revierte con el código

- Variables de entorno (este bloque de dependencias no añade ninguna).
- Migraciones de base de datos (este bloque no incluye migraciones).
- Datos ya escritos (pagos, órdenes): un rollback de código no los deshace.

---

## Criterios de "sano" tras cada paso

- `admin.rabbitty.me` 200 · `/pos` 200 · `/pay/<uuid>` 200 y sin token muestra “Enlace de pago inválido o expirado”.
- `app.rabbitty.me` 200 · `/pay/<uuid>` 200 sin rebotar · `/api/pay/context` 401 sin sesión.
- `www.rabbitty.me` 200 · `/impresos` 200 · `/pay/<uuid>?t=x` 307 hacia admin.
- Prueba manual corta: login del admin, abrir POS, y abrir el enlace de pago.

---

## Bitácora

| Fecha | Paso | Commit | Resultado | Rollback |
|---|---|---|---|---|
| 2026-12-03 | Base (post pago firmado) | `29d3f3a7` | OK | — |
| 2026-12-03 | Landing → Next 16.5.0 | `c8b40c57` | OK · smoke 9/9 · deploy Vercel completado | promote del build anterior |
| 2026-12-03 | App → Next 16.5.0 | `eeb94db0` | OK · smoke 9/9 · Vercel success · /pay sin sesión OK | promote del build anterior |
| 2026-12-03 | Admin → Next 16.5.0 | `918e026f` | OK · smoke 9/9 · Railway SUCCESS · /pay con token inválido rechaza | Railway redeploy anterior |
| 2026-12-03 | next-auth beta.32 / @auth/core 0.41.3 | `5f5026e7` | OK · /api/auth/session null · /login 200 · Railway SUCCESS | Railway redeploy anterior |
| 2026-12-03 | Overrides (undici, websocket-driver, vitest) | `1cb1e738` | OK · typecheck 12/12 · build 5/5 · smoke 9/9 | Railway/Vercel build anterior |
| 2026-12-03 | maplibre-gl 5.24.1 | `4f5f0977` | OK · Vercel success · smoke 9/9 · **QA visual del mapa pendiente en dispositivo** | promote del build anterior |
| 2026-12-04 | Cierre de riesgos de dev (vitest 4, overrides) | pendiente | typecheck 12/12 · build 5/5 · tests 334 · audit 0 críticas | Railway/Vercel build anterior |

---

## Riesgos aceptados (solo desarrollo / build)

Tras esta ronda, `pnpm audit` ya no reporta críticas ni altas en dependencias de producción.
Quedan avisos en herramientas que **no se ejecutan en el runtime**:

Estado tras la ronda de mitigación (2026-12-04): **0 críticas** y ninguna alta en runtime.
`vitest` subió a 4.1.12 (elimina `tinypool`), `vite` a 7.3.8 y se fijaron `cross-spawn 7.1.0`,
`brace-expansion 1.1.20`, `js-yaml 4.3.2`, `source-map-js 1.2.2`, `browserslist 4.28.7`,
`ws 8.23.0` y `tar 7.5.24`.

Quedan altas **solo de herramientas**, documentadas:

| Paquete | Dónde | Por qué se acepta | Cómo se cerraría |
|---|---|---|---|
| `tar` (vía `@capacitor/cli`) | build de la app nativa | Exige `tar >= 8` (salto mayor) y solo procesa plantillas propias, no tarballs de terceros. | Probar `capacitor` con tar 8 en un build nativo y subir el override. |
| `zod 4.4.1` (vía `eslint-plugin-react-hooks`) | lint | Dependencia fija de `eslint-config-next`; no se ejecuta en runtime. | Subir `eslint-plugin-react-hooks` cuando Next lo permita. |

Cero críticas: `pnpm audit` ya no reporta ninguna.

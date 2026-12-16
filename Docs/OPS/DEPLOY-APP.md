# Deploy de la app (`telegram-miniapp`)

Desde el **16 dic 2026** la app vive en el equipo **`deltoros-projects`** (Pro) y
**no tiene vínculo con Git**: la transferencia lo perdió. Eso es deliberado y
conviene mantenerlo así — ningún `push` gasta build minutes. El costo es que el
deploy es explícito, y para eso está el script.

```bash
scripts/deploy-app.sh
```

## Qué hace, en orden

| Paso | Por qué |
|---|---|
| 1. Compara `HEAD` con producción y, si hay commits nuevos, verifica que toquen `telegram-miniapp` o `packages` | Un build de Next son minutos; un commit de docs no debe reconstruir la app |
| 2. Rechaza el árbol sucio | Código sin commitear viajaría en silencio |
| 3. `vercel pull` | Trae las variables de producción a `.vercel/` (ignorado por git) |
| 4. `vercel build --prod` | Construye **local**; la nube solo recibe artefactos |
| 5. `vercel deploy --prebuilt --archive=tgz` | Nada de build remoto; el `tgz` acelera la subida |
| 6. Verifica alias + health, luego el smoke | Un deploy que rompe la caja no puede quedarse "porque el build pasó" |
| 7. Revierte si falla | `vercel rollback` al deployment anterior |
| 8. Guarda un marcador | Permite el salto por commit del paso 1 |

## Opciones

| Comando | Efecto |
|---|---|
| `scripts/deploy-app.sh` | Deploy normal. Sale con "sin cambios" si el commit ya está en producción **o** si los commits nuevos no tocan la app |
| `--force` | Despliega aunque no haya cambios en la app |
| `--dry-run` | Muestra qué haría, sin tocar nada |
| `--allow-dirty` | Permite desplegar con cambios sin commitear |
| `--no-verify` | No corre el smoke (no recomendado: es la red de seguridad) |

## Requisitos

- `VERCEL_DELTOROS_ACCESS_TOKEN` en el entorno o en `.env`.
- Equipo `deltoros-projects`; el proyecto se enlaza solo la primera vez
  (`.vercel/project.json`, ignorado por git).
- El proyecto usa `rootDirectory=telegram-miniapp`, así que **Vercel CLI debe
  correr desde la raíz del repo**. Construir desde dentro de la carpeta duplica
  el prefijo y falla con `ENOENT .../telegram-miniapp/telegram-miniapp/package.json`.

## Estado y logs

- Marcador: `.vercel/last-deploy-app.json` (commit, deployment id, URL, fecha).
- Log de cada corrida: `~/.local/share/rabbitty-backups/deploy-app-<UTC>.log`.
- La verificación dura es el **alias**: `app.rabbitty.me` debe apuntar al
  deployment nuevo. El `commit` del health es informativo.

## Verificación real (16 dic 2026)

| Prueba | Resultado |
|---|---|
| Primer deploy | `60dd5c1` en `https://telegram-miniapp-j0zdeptg9-deltoros-projects.vercel.app` |
| Alias | `app.rabbitty.me` → deployment nuevo, health `ok` |
| Smoke | OK |
| Segunda corrida | "sin cambios: 60dd5c1 ya sirve producción" |
| Commit de docs (sin tocar la app) | "sin cambios en telegram-miniapp ni packages entre 60dd5c1 y f7c069b: no se reconstruye" |
| Rollback automático | probado por accidente en la primera corrida: revirtió y producción siguió sana |

## Landing: `scripts/deploy-landing.sh`

Mismo mecanismo con dos diferencias:

- Solo despliega si cambian `landing-page` o `packages`. Un commit de la app, del
  admin o de docs **no** reconstruye el sitio.
- La verificación es alias + `200` en `/` y `/impresos` (la landing no tiene
  `/api/health`).

```bash
scripts/deploy-landing.sh            # salta si no hay cambios en la landing
scripts/deploy-landing.sh --force    # fuerza
```

Validado en `--dry-run`; el primer deploy real queda pendiente de ventana.

## El enlace es compartido

`.vercel/project.json` es por carpeta y **los dos scripts usan la misma raíz**
(ambos proyectos tienen `rootDirectory`), así que se pisan. Por eso cada script
lee el `projectId` enlazado y re-enlaza si no es el suyo. Alternar app y landing
es seguro.

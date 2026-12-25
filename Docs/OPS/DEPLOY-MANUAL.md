# Deploy manual (GitHub · Vercel · Railway)

Regla desde el 22 dic 2026: **nada se despliega solo**. Un push a `main` no
dispara builds en ninguna plataforma.

| Plataforma | Cómo se despliega | Cuándo |
|---|---|---|
| **GitHub** | `git push` manual, solo con autorización | cuando se pide |
| **Vercel (app)** | `scripts/deploy-app.sh` — build local prebuilt, `--prebuilt --archive=tgz`; salta si el commit/rutas no cambian | cuando app tiene cambios |
| **Vercel (landing)** | `scripts/deploy-landing.sh` — igual, solo si cambia `landing-page` | cuando landing tiene cambios |
| **Railway** | `scripts/deploy-railway.sh <servicio> [mensaje]` — sube el repo local con `railway up` y construye con el `railway.json` raíz | solo el servicio que cambió |

## Railway: estado de auto-deploy

Los 5 servicios conectados a GitHub fueron **desconectados** (`railway service
source disconnect`): `rabbitty-admin`, `rabbitty-bot`, `rabbitty-kds`,
`rabbitty-landing`, `rabbitty-oracle`. Los de imagen (`rabbitty-ollama`,
`rabbitty-realtime`, `Redis`, `rabbitty-cron-5m`) nunca tuvieron auto-deploy.

Para desplegar uno: `scripts/deploy-railway.sh rabbitty-admin "motivo"`.
La construcción es remota con Nixpacks (Railway no soporta artefactos prebuilt
como Vercel); los scripts de Vercel sí son prebuilt.

## Servicios pausados / límites

- **IPFS e IPFS-API**: 0 réplicas en región `iad` (pausados el 22 dic 2026). El
  código no los usa: el anclaje legal va a `rpc.ipfs.pandoras.finance`.
  Para reactivar: `railway service scale --service rabbitty-ipfs --environment production iad=1`.
- **rabbitty-oracle**: se queda. Se usa desde `oracle-client.ts` (minteo
  on-chain de `/api/business/scan/mint`, `ORACLE_URL` → `api.rabbitty.me`).
- **Límite de gasto Railway** (workspace): soft **$20**, hard **$30**
  (`railway usage limit status`).

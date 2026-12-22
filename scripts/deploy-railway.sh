#!/usr/bin/env bash
#
# ── Deploy manual a Railway ──────────────────────────────────────────────────
#
# Regla desde el 22 dic 2026: NINGÚN servicio de Railway se despliega solo.
# Los 5 servicios que estaban conectados a GitHub (admin, bot, kds, landing,
# oracle) quedaron desconectados; un push a main ya no dispara builds.
#
# Este script sube el repo local al servicio indicado y deja que Railway
# construya con el `railway.json` de la raíz (Nixpacks). Solo despliega el
# servicio que pidas: los demás no se tocan.
#
# Uso:
#   scripts/deploy-railway.sh rabbitty-admin "mensaje opcional"
#   scripts/deploy-railway.sh rabbitty-bot
#
# Servicios desplegables desde este repo:
#   rabbitty-admin · rabbitty-bot · rabbitty-kds · rabbitty-landing · rabbitty-oracle
#
# Servicios con imagen (no se despliegan con esto):
#   rabbitty-ollama · rabbitty-realtime · Redis · rabbitty-cron-5m · ipfs (pausados)
#
set -euo pipefail

SERVICE="${1:-}"
MESSAGE="${2:-manual deploy}"

case "$SERVICE" in
  rabbitty-admin|rabbitty-bot|rabbitty-kds|rabbitty-landing|rabbitty-oracle) ;;
  *)
    echo "Uso: scripts/deploy-railway.sh <rabbitty-admin|rabbitty-bot|rabbitty-kds|rabbitty-landing|rabbitty-oracle> [mensaje]" >&2
    exit 2
    ;;
esac

ROOT="$(git rev-parse --show-toplevel)"
# El proyecto de Railway está enlazado desde apps/admin.
cd "$ROOT/apps/admin"

echo "Deploy manual de $SERVICE (commit $(git -C "$ROOT" rev-parse --short HEAD))…"
railway up "$ROOT" \
  --service "$SERVICE" \
  --environment production \
  --ci \
  --message "$MESSAGE" 2>&1 | grep -v "warning: Config as Code\|→ Migrate\|Existing files keep working" | tail -20

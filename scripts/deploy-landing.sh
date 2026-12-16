#!/usr/bin/env bash
#
# ── Deploy de la landing (rabbitty) al equipo Pro ───────────────────────
#
# Mismo mecanismo que `deploy-app.sh`, con una diferencia que importa: solo
# despliega cuando cambian los archivos de la landing. Un commit del admin, de
# la app o de docs no reconstruye el sitio.
#
# Qué hace, en orden, y por qué así:
#
#  1. Se salta el deploy si el commit actual ya es el que sirve producción.
#     Un build de Next son minutos de build; repetirlo sin cambios es gasto.
#     Compara HEAD contra el marcador local Y contra el deployment que tiene
#     el alias (si alguien desplegó por fuera, el marcador se ignora).
#  2. Se niega a desplegar con el árbol sucio (código sin commitear viajaría en
#     silencio). `--allow-dirty` lo permite a sabiendas.
#  3. `vercel pull` trae las variables de producción (quedan en .vercel/,
#     ignorado por git).
#  4. `vercel build --prod` construye local; la nube solo recibe artefactos.
#  5. `vercel deploy --prebuilt --archive=tgz`: nada de build remoto.
#  6. Verifica health y corre el smoke. Si algo falla, revierte producción al
#     deployment anterior y lo dice. Un deploy que rompe la caja no puede
#     quedarse "porque el build pasó".
#
# Uso:
#   scripts/deploy-landing.sh                 # deploy normal (salta si no hay cambios)
#   scripts/deploy-landing.sh --force         # despliega aunque el commit sea el mismo
#   scripts/deploy-landing.sh --dry-run       # muestra qué haría, sin tocar nada
#   scripts/deploy-landing.sh --allow-dirty   # permite desplegar con cambios sin commitear
#   scripts/deploy-landing.sh --no-verify     # no corre smoke (no recomendado)
#
set -euo pipefail

PROJECT="rabbitty"
PROJECT_ID="prj_Q17QrIucayOV4mY8uffw3dPsWuCp"
SCOPE="deltoros-projects"
TEAM_ID="team_IiQTmledcnDAtLzODeZ4eOSU"
DOMAIN="www.rabbitty.me"
DIR="landing-page"
API="https://api.vercel.com"
BACKUPS="$HOME/.local/share/rabbitty-backups"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
LOG="$BACKUPS/deploy-landing-$STAMP.log"

FORCE=0
DRY=0
ALLOW_DIRTY=0
VERIFY=1
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    --dry-run) DRY=1 ;;
    --allow-dirty) ALLOW_DIRTY=1 ;;
    --no-verify) VERIFY=0 ;;
    -h|--help) sed -n '2,45p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Opción desconocida: $arg" >&2; exit 2 ;;
  esac
done

mkdir -p "$BACKUPS"
log() { printf '%s %s\n' "$(date -u +%H:%M:%S)" "$*" | tee -a "$LOG"; }
die() { log "ERROR: $*"; exit 1; }

cd "$(git rev-parse --show-toplevel)"

# ── Token (nunca se imprime) ─────────────────────────────────────────────────
TOKEN="${VERCEL_DELTOROS_ACCESS_TOKEN:-}"
if [ -z "$TOKEN" ] && [ -f ".env" ]; then
  TOKEN="$(grep -m1 -E '^VERCEL_DELTOROS_ACCESS_TOKEN=' .env | cut -d= -f2- | tr -d '"'"'"' \r' || true)"
fi
[ -n "$TOKEN" ] || die "falta VERCEL_DELTOROS_ACCESS_TOKEN (env o .env)"

COMMIT="$(git rev-parse HEAD)"
SHORT="$(git rev-parse --short=7 HEAD)"
MARKER=".vercel/last-deploy-landing.json"

api() { # api <path>
  curl -sS -m 30 -H "Authorization: Bearer $TOKEN" "$API$1"
}

# ── 1. Árbol limpio ─────────────────────────────────────────────────────────
DIRTY="$(git status --porcelain -- "$DIR" packages 2>/dev/null || true)"
if [ -n "$DIRTY" ] && [ "$ALLOW_DIRTY" -eq 0 ]; then
  log "hay cambios sin commitear en $DIR o packages:"
  printf '%s\n' "$DIRTY" | sed 's/^/    /' | tee -a "$LOG"
  die "commitea primero, o usa --allow-dirty si de verdad quieres desplegar esto"
fi

# ── 2. ¿Hay algo nuevo que desplegar? ───────────────────────────────────────
PROD_DEPLOY="$(api "/v4/aliases?projectId=$PROJECT_ID&limit=100&teamId=$TEAM_ID" \
  | python3 -c 'import json,sys
d=json.load(sys.stdin)
print(next((a.get("deploymentId","") for a in d.get("aliases",[]) if a.get("alias")=="www.rabbitty.me"),""))' 2>/dev/null || true)"

LAST_COMMIT=""
LAST_DEPLOY=""
if [ -f "$MARKER" ]; then
  LAST_COMMIT="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("commit",""))' "$MARKER" 2>/dev/null || true)"
  LAST_DEPLOY="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("deploymentId",""))' "$MARKER" 2>/dev/null || true)"
fi

log "HEAD=$SHORT · producción=$PROD_DEPLOY · marcador=$LAST_DEPLOY ($LAST_COMMIT)"

if [ "$FORCE" -eq 0 ] && [ -n "$LAST_COMMIT" ] && [ "$LAST_DEPLOY" = "$PROD_DEPLOY" ]; then
  if [ "$LAST_COMMIT" = "$COMMIT" ]; then
    log "sin cambios: $SHORT ya sirve producción. Nada que desplegar (usa --force para forzar)."
    exit 0
  fi
  # Commits nuevos que no tocan la app (docs, runbooks, otras apps) no merecen
  # un build de Next. Es la misma idea que turbo-ignore, pero local y gratis.
  if git cat-file -e "$LAST_COMMIT^{commit}" 2>/dev/null \
     && git diff --quiet "$LAST_COMMIT" "$COMMIT" -- "$DIR" packages 2>/dev/null; then
    log "sin cambios en $DIR ni packages entre ${LAST_COMMIT:0:7} y $SHORT: no se reconstruye."
    log "(para desplegar de todas formas: --force)"
    exit 0
  fi
fi

if [ "$DRY" -eq 1 ]; then
  log "dry-run: haría pull → build → deploy --prebuilt de $PROJECT ($SHORT)"
  log "dry-run: verificaría https://$DOMAIN/api/health y el smoke"
  exit 0
fi

# ── 3. Enlace y variables ───────────────────────────────────────────────────
# Ojo: el proyecto tiene rootDirectory=telegram-miniapp, así que Vercel CLI debe
# correr desde la RAÍZ del repo. Construir desde dentro de la carpeta duplica el
# prefijo (busca telegram-miniapp/telegram-miniapp/package.json).
# El enlace (.vercel/project.json) es único por carpeta y lo comparten los dos
# scripts (app y landing): si quedó apuntando al otro proyecto, se re-enlaza.
LINKED="$(python3 -c 'import json
try: print(json.load(open(".vercel/project.json")).get("projectId",""))
except Exception: print("")' 2>/dev/null || true)"
if [ "$LINKED" != "$PROJECT_ID" ]; then
  log "enlazando $PROJECT con el equipo $SCOPE"
  npx vercel link --yes --scope "$SCOPE" --project "$PROJECT" --token "$TOKEN" >>"$LOG" 2>&1 \
    || die "no pude enlazar el proyecto (revisa $LOG)"
fi

log "pull de variables de producción"
npx vercel pull --yes --environment=production --scope "$SCOPE" --token "$TOKEN" >>"$LOG" 2>&1 \
  || die "vercel pull falló (revisa $LOG)"

# ── 4. Build local ──────────────────────────────────────────────────────────
log "build local (prebuilt, sin build remoto)"
NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 \
  npx vercel build --prod --scope "$SCOPE" --token "$TOKEN" >>"$LOG" 2>&1 \
  || die "el build falló (revisa $LOG); producción sigue como estaba"

# ── 5. Deploy ───────────────────────────────────────────────────────────────
# El CLI imprime JSON cuando no hay TTY, así que no sirve `tail -n1`: se busca la
# URL en toda la salida y, si no aparece, se toma el deployment de producción más
# reciente creado después de arrancar este script.
START_MS="$(( $(date +%s) * 1000 ))"
log "subiendo artefactos"
DEPLOY_OUT="$(npx vercel deploy --prebuilt --prod --archive=tgz --yes \
  --scope "$SCOPE" --token "$TOKEN" \
  --meta "githubCommitSha=$COMMIT" --meta "githubCommitRef=main" 2>>"$LOG" || true)"

DEPLOY_URL="$(printf '%s' "$DEPLOY_OUT" | grep -oE 'https://[A-Za-z0-9._-]+\.vercel\.app' | head -n1 || true)"
NEW_ID=""
if [ -n "$DEPLOY_URL" ]; then
  DEPLOY_HOST="$(printf '%s' "$DEPLOY_URL" | sed -E 's#https?://##; s#/.*##')"
  NEW_ID="$(api "/v13/deployments/$DEPLOY_HOST?teamId=$TEAM_ID" \
    | python3 -c 'import json,sys;print(json.load(sys.stdin).get("id",""))' 2>/dev/null || true)"
fi
if [ -z "$NEW_ID" ]; then
  NEW_ID="$(api "/v6/deployments?projectId=$PROJECT_ID&target=production&limit=10&teamId=$TEAM_ID" \
    | python3 -c 'import json,sys
start=int(sys.argv[1])
d=json.load(sys.stdin).get("deployments",[])
c=[x for x in d if (x.get("createdAt") or 0)>=start and x.get("readyState") in ("READY","BUILDING","QUEUED")]
c.sort(key=lambda x: x.get("createdAt") or 0, reverse=True)
print(c[0]["uid"] if c else "")' "$START_MS" 2>/dev/null || true)"
  if [ -n "$NEW_ID" ]; then
    DEPLOY_URL="$(api "/v13/deployments/$NEW_ID?teamId=$TEAM_ID" \
      | python3 -c 'import json,sys;d=json.load(sys.stdin);print("https://"+d.get("url",""))' 2>/dev/null || true)"
  fi
fi

[ -n "$NEW_ID" ] || die "no pude identificar el deployment creado (revisa $LOG)"
log "deployment: ${DEPLOY_URL:-?} · id: $NEW_ID"

# ── 6. Verificación ─────────────────────────────────────────────────────────
# La landing no tiene /api/health: la prueba es el alias apuntando al deployment
# nuevo y el sitio respondiendo 200 en la portada y en una ruta real.
verify_ok() {
  local i alias_id code
  for i in $(seq 1 30); do
    alias_id="$(api "/v4/aliases?projectId=$PROJECT_ID&limit=100&teamId=$TEAM_ID" \
      | python3 -c 'import json,sys
d=json.load(sys.stdin)
print(next((a.get("deploymentId","") for a in d.get("aliases",[]) if a.get("alias")=="www.rabbitty.me"),""))' 2>/dev/null || true)"
    code="$(curl -s -o /dev/null -w '%{http_code}' -m 10 "https://$DOMAIN/" || true)"
    if [ -n "$NEW_ID" ] && [ "$alias_id" = "$NEW_ID" ] && [ "$code" = "200" ]; then
      log "alias apunta al deployment nuevo y la portada responde 200"
      return 0
    fi
    sleep 5
  done
  log "el alias/sitio no confirmaron el deployment nuevo en 150 s (alias=$alias_id nuevo=$NEW_ID http=$code)"
  return 1
}

rollback() {
  log "revirtiendo producción al deployment anterior"
  if npx vercel rollback --yes --scope "$SCOPE" --token "$TOKEN" >>"$LOG" 2>&1; then
    log "rollback aplicado"
  else
    log "ROLLBACK FALLÓ: revisa el dashboard antes de seguir"
  fi
}

if ! verify_ok; then
  rollback
  die "el deploy no quedó sano; producción revertida"
fi

if [ "$VERIFY" -eq 1 ]; then
  log "verificando rutas de la landing"
  local_ok=1
  for r in / /impresos; do
    c="$(curl -s -o /dev/null -w '%{http_code}' -m 15 "https://$DOMAIN$r" || true)"
    log "  $r -> $c"
    [ "$c" = "200" ] || local_ok=0
  done
  if [ "$local_ok" -eq 0 ]; then
    rollback
    die "la landing no responde 200; producción revertida (detalle en $LOG)"
  fi
  log "landing OK"
fi

# ── 7. Marcador para el salto por commit ─────────────────────────────────────
mkdir -p ".vercel"
python3 - "$MARKER" "$COMMIT" "${NEW_ID:-$PROD_DEPLOY}" "$DEPLOY_URL" <<'PY'
import json, sys
from datetime import datetime, timezone
path, commit, dep, url = sys.argv[1:5]
json.dump({"commit": commit, "deploymentId": dep, "url": url,
           "at": datetime.now(timezone.utc).isoformat(timespec="seconds")},
          open(path, "w"), indent=2)
PY

log "LISTO · $SHORT desplegado en https://$DOMAIN"
log "log completo: $LOG"

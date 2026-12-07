#!/usr/bin/env bash
# Smoke de producción (solo lectura). No escribe ni autentica.
# Uso: ./scripts/smoke-deploy.sh
# Sale con código 1 si algo crítico falla.

set -uo pipefail
FAIL=0

check() {
  local label="$1" expected="$2" url="$3"
  local code
  code=$(curl -s -o /dev/null -w "%{http_code}" -m 25 "$url" || echo "000")
  if [ "$code" = "$expected" ]; then
    printf "  ok    %-34s %s\n" "$label" "$code"
  else
    printf "  FAIL  %-34s %s (esperado %s)\n" "$label" "$code" "$expected"
    FAIL=1
  fi
}

echo "── Landing (www) ──"
check "home" 200 "https://www.rabbitty.me/"
check "impresos" 200 "https://www.rabbitty.me/impresos"
code=$(curl -s -o /dev/null -w "%{http_code}" -m 25 "https://www.rabbitty.me/pay/smoke-test?t=x.y" || echo "000")
if [ "$code" = "307" ]; then printf "  ok    %-34s %s\n" "pay redirect" "$code"; else printf "  FAIL  %-34s %s\n" "pay redirect" "$code"; FAIL=1; fi

echo "── App (app.rabbitty.me) ──"
check "home" 200 "https://app.rabbitty.me/"
check "pay sin sesión" 200 "https://app.rabbitty.me/pay/11111111-2222-3333-4444-555555555555"
check "api context 401" 401 "https://app.rabbitty.me/api/pay/context?orderId=11111111-2222-3333-4444-555555555555"
check "api receipt 401" 401 "https://app.rabbitty.me/api/pay/receipt?orderId=11111111-2222-3333-4444-555555555555"
check "feed" 200 "https://app.rabbitty.me/api/feed"
FEED_SRC=$(curl -s -D - -o /dev/null -m 25 "https://app.rabbitty.me/api/feed" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-feed-source"{print $2}' | tail -1)
printf "  info  %-34s %s\n" "feed source" "${FEED_SRC:-?}"

# Detalle de negocio por el gateway: se toma el primer id del feed para no
# fijar un negocio concreto en el script.
BIZ_ID=$(curl -s -m 25 "https://app.rabbitty.me/api/feed" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);process.stdout.write(j.data?.[0]?.id||"")}catch{}})')
if [ -n "$BIZ_ID" ]; then
  check "business detalle" 200 "https://app.rabbitty.me/api/business/$BIZ_ID"
  BIZ_SRC=$(curl -s -D - -o /dev/null -m 25 "https://app.rabbitty.me/api/business/$BIZ_ID" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-business-source"{print $2}' | tail -1)
  printf "  info  %-34s %s\n" "business source" "${BIZ_SRC:-?}"
  check "bunz discover" 200 "https://app.rabbitty.me/api/bunz/discover?lat=19.4326&lng=-99.1332"
  BUNZ_SRC=$(curl -s -D - -o /dev/null -m 25 "https://app.rabbitty.me/api/bunz/discover?lat=19.4326&lng=-99.1332" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-bunz-source"{print $2}' | tail -1)
  printf "  info  %-34s %s\n" "bunz source" "${BUNZ_SRC:-?}"
  check "pay capabilities" 200 "https://app.rabbitty.me/api/pay/capabilities?businessId=$BIZ_ID"
  CAPS_SRC=$(curl -s -D - -o /dev/null -m 25 "https://app.rabbitty.me/api/pay/capabilities?businessId=$BIZ_ID" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-pay-caps-source"{print $2}' | tail -1)
  printf "  info  %-34s %s\n" "pay caps source" "${CAPS_SRC:-?}"
  check "orders activos 401" 401 "https://app.rabbitty.me/api/orders/active"
  CHECKOUT_CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 25 -X POST -H "Content-Type: application/json" -d '{"items":[{"id":"00000000-0000-4000-8000-000000000000","price":1,"quantity":1}]}' "https://app.rabbitty.me/api/pos/checkout")
  if [ "$CHECKOUT_CODE" = "401" ]; then printf "  ok    %-34s %s\n" "checkout sin sesión" "$CHECKOUT_CODE"; else printf "  FAIL  %-34s %s (esperado 401)\n" "checkout sin sesión" "$CHECKOUT_CODE"; FAIL=1; fi
  CHAT_CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 25 -X POST -H "Content-Type: application/json" -d '{}' "https://app.rabbitty.me/api/chat/order")
  if [ "$CHAT_CODE" = "401" ]; then printf "  ok    %-34s %s\n" "pedido chat sin sesión" "$CHAT_CODE"; else printf "  FAIL  %-34s %s (esperado 401)\n" "pedido chat sin sesión" "$CHAT_CODE"; FAIL=1; fi
  CASH_CODE=$(curl -s -o /dev/null -w "%{http_code}" -m 25 -X POST -H "Content-Type: application/json" -d '{"orderId":"00000000-0000-4000-8000-000000000000"}' "https://app.rabbitty.me/api/pos/request-cash")
  if [ "$CASH_CODE" = "401" ]; then printf "  ok    %-34s %s\n" "pedir cuenta sin sesión" "$CASH_CODE"; else printf "  FAIL  %-34s %s (esperado 401)\n" "pedir cuenta sin sesión" "$CASH_CODE"; FAIL=1; fi
  check "seguimiento 404" 404 "https://app.rabbitty.me/api/track/00000000-0000-4000-8000-000000000000"
else
  printf "  FAIL  %-34s %s\n" "business detalle" "sin id en el feed"
  FAIL=1
fi

echo "── Admin ──"
check "home" 200 "https://admin.rabbitty.me/"
check "pos" 200 "https://admin.rabbitty.me/pos"
check "pay page" 200 "https://admin.rabbitty.me/pay/11111111-2222-3333-4444-555555555555"

echo
if [ "$FAIL" = "0" ]; then
  echo "SMOKE OK"
else
  echo "SMOKE CON FALLOS"
fi
exit "$FAIL"

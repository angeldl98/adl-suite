#!/usr/bin/env bash
set -euo pipefail

BASE=${BASE:-http://localhost:4101}
RECON=${RECON:-http://localhost:4315}
SYMBOL=${SYMBOL:-AAPL}
PRICE=${PRICE:-100}
QTY=${QTY:-1}
IDEMPOTENCY=${IDEMPOTENCY:-smoke-$(date +%s)}

log() {
  echo "[$(date -u +'%Y-%m-%dT%H:%M:%SZ')] $*"
}

json_field() {
  python3 -c 'import sys,json,os
data = sys.stdin.read()
if not data.strip():
    sys.exit(1)
obj = json.loads(data)
path = os.environ.get("FIELD","")
cur = obj
for part in path.split("."):
    if isinstance(cur, dict):
        cur = cur.get(part)
    else:
        cur = None
        break
if cur is None:
    print("")
elif isinstance(cur, (str,int,float)):
    print(cur)
else:
    print(json.dumps(cur))'
}

log "creating account"
account_id=$(
  curl -s -X POST "$BASE/accounts" \
    -H "Content-Type: application/json" \
    -d '{"name":"smoke-account","base_currency":"USD"}' | FIELD="account.id" json_field
)
if [[ -z "$account_id" ]]; then
  log "failed to create account"
  exit 1
fi

log "creating portfolio"
portfolio_id=$(
  curl -s -X POST "$BASE/portfolios" \
    -H "Content-Type: application/json" \
    -d '{"account_id":"'"$account_id"'","name":"smoke-portfolio"}' | FIELD="portfolio.id" json_field
)
if [[ -z "$portfolio_id" ]]; then
  log "failed to create portfolio"
  exit 1
fi

log "seeding cash"
curl -s -X POST "$BASE/cash/seed" \
  -H "Content-Type: application/json" \
  -d '{"portfolio_id":"'"$portfolio_id"'","amount":10000,"reason":"smoke"}' >/dev/null

log "upserting price snapshot"
curl -s -X POST "$BASE/prices" \
  -H "Content-Type: application/json" \
  -d '{"symbol":"'"$SYMBOL"'","price":'"$PRICE"',"as_of":"'"$(date -u +"%Y-%m-%dT%H:%M:%SZ")"'","source":"smoke"}' >/dev/null

log "placing order"
order_id=$(
  curl -s -X POST "$BASE/orders" \
    -H "Content-Type: application/json" \
    -d '{"portfolio_id":"'"$portfolio_id"'","account_id":"'"$account_id"'","symbol":"'"$SYMBOL"'","side":"BUY","type":"MARKET","quantity":'"$QTY"',"idempotency_key":"'"$IDEMPOTENCY"'"}' | FIELD="order.id" json_field
)
if [[ -z "$order_id" ]]; then
  log "failed to create order"
  exit 1
fi

status=""
for i in {1..10}; do
  status=$(curl -s "$BASE/orders/$order_id" | FIELD="order.status" json_field)
  log "order status attempt $i => ${status:-unknown}"
  if [[ "$status" == "COMPLETED" ]]; then
    break
  fi
  sleep 3
done

if [[ "$status" != "COMPLETED" ]]; then
  log "order did not complete (status=$status)"
  exit 1
fi

log "running reconciliation"
mismatches=$(curl -s -X POST "$RECON/reconcile/run" \
  -H "Content-Type: application/json" \
  -d '{"portfolio_id":"'"$portfolio_id"'"}' | FIELD="mismatches" json_field)

if [[ "$mismatches" != "[]" ]]; then
  log "reconciler mismatches detected: ${mismatches}"
  exit 1
fi

log "smoke test passed: order $order_id completed and no mismatches"


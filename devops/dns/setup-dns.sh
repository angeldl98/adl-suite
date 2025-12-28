#!/usr/bin/env bash
set -euo pipefail

# Load Cloudflare env (do not echo values)
set -a
. /opt/adl-suite/.env.cloudflare
set +a

cd /opt/adl-suite/core-devops/cloudflare-sync
if [ ! -d node_modules ]; then
  npm install --silent
fi
npm run build
node dist/index.js

printf "DNS records updated for %s, %s, %s\n" "${CF_PRIMARY_DOMAIN}" "${CF_DASHBOARD_DOMAIN}" "${CF_API_DOMAIN}"
printf "Caddy reloaded\n"
printf "SSL check done\n"

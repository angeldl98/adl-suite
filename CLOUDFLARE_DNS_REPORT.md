# Cloudflare DNS + Caddy Integration (Secure)

## Archivos creados
- `/opt/adl-suite/core-devops/cloudflare-sync/README.md`
- `/opt/adl-suite/core-devops/cloudflare-sync/package.json`
- `/opt/adl-suite/core-devops/cloudflare-sync/tsconfig.json`
- `/opt/adl-suite/core-devops/cloudflare-sync/src/cloudflare-client.ts`
- `/opt/adl-suite/core-devops/cloudflare-sync/src/dns-bootstrap.ts`
- `/opt/adl-suite/core-devops/cloudflare-sync/src/env-updater.ts`
- `/opt/adl-suite/core-devops/cloudflare-sync/src/caddy-updater.ts`
- `/opt/adl-suite/core-devops/cloudflare-sync/src/ssl-check.ts`
- `/opt/adl-suite/core-devops/cloudflare-sync/src/index.ts`
- `/opt/adl-suite/devops/dns/setup-dns.sh`

## Cómo usar
1) Edita `/opt/adl-suite/.env.cloudflare` con valores reales: `CF_API_TOKEN`, `CF_ACCOUNT_ID`, `CF_ZONE_NAME`, `CF_PRIMARY_DOMAIN`, `CF_DASHBOARD_DOMAIN`, `CF_API_DOMAIN`, `SERVER_PUBLIC_IP` (opcional).
2) Carga las variables en shell:
   ```bash
   set -a
   . /opt/adl-suite/.env.cloudflare
   set +a
   ```
3) Ejecuta:
   ```bash
   bash /opt/adl-suite/devops/dns/setup-dns.sh
   ```

## Qué hace el flujo
- Lee env desde `.env.cloudflare` (sin exponer valores).
- Obtiene/crea A records en Cloudflare para primario, dashboard y API (proxied=true).
- Actualiza `/opt/adl-suite/.env` con dominios ADL.
- Actualiza `Caddyfile` reemplazando placeholders de dominio.
- Ejecuta `docker compose up -d caddy` para recargar Caddy.
- Realiza comprobación HTTPS básica a los tres dominios y muestra estatus HTTP.

## TODOs / Limitaciones
- No se ejecutó el flujo en este entorno (requiere credenciales reales y conectividad).
- La detección de IP usa `SERVER_PUBLIC_IP` o `hostname -I`; ajustar si la red requiere otra interfaz.
- La sustitución de dominios en Caddyfile asume placeholders (`PRIMARY_DOMAIN`, `DASHBOARD_DOMAIN`, `API_DOMAIN` o `*.example.com` para dashboard/api); revisar si hay otros patrones.
- Opcional: integrar lectura desde core-secrets en lugar de `.env.cloudflare` (no implementado para evitar gestionar secretos aquí).

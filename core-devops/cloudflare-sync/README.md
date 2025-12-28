# Cloudflare DNS Sync (Secure)

Este módulo gestiona DNS en Cloudflare para ADL Suite usando solo variables de entorno cargadas desde `/opt/adl-suite/.env.cloudflare` o servicios de secretos. Ningún token o ID se almacena en código.

Variables esperadas:
- `CF_API_TOKEN`
- `CF_ACCOUNT_ID`
- `CF_ZONE_NAME`
- `CF_PRIMARY_DOMAIN`
- `CF_DASHBOARD_DOMAIN`
- `CF_API_DOMAIN`
- `SERVER_PUBLIC_IP` (opcional, autodetección fallback)

Flujo:
1. Carga env (`.env.cloudflare` vía dotenv en runtime).
2. `cloudflare-client` obtiene `zoneId` y realiza upsert de A records.
3. `dns-bootstrap` asegura A records para dominios primario, dashboard y API.
4. `env-updater` actualiza `/opt/adl-suite/.env` con dominios ADL.
5. `caddy-updater` actualiza `Caddyfile` y puede recargar Caddy.
6. `ssl-check` hace GET a los dominios para validar respuesta HTTPS (sin exponer secretos).

Seguridad:
- No se registran valores de secretos.
- Tokens/IDs deben provenir de env o core-secrets; nunca hardcodeados.

Uso:
- Cargar env: `set -a; . /opt/adl-suite/.env.cloudflare; set +a`
- Construir: `npm run build`
- Ejecutar: `node dist/index.js`

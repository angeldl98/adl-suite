# DOMAINS_AND_SSL

## Variables requeridas
- `ADL_PRIMARY_DOMAIN` — landing (ej: `adl.example.com`)
- `ADL_DASHBOARD_DOMAIN` — dashboard (ej: `dashboard.adl.example.com`)
- `ADL_API_DOMAIN` — API/gateway (ej: `api.adl.example.com`)

## DNS
1) Crear registros A para cada dominio apuntando a la IP pública del servidor Hetzner.
2) Esperar propagación DNS antes de recargar Caddy (Let's Encrypt necesita resolverlos).

## Caddy (docker compose)
- Archivo: `/opt/adl-suite/Caddyfile` (usa variables ADL_*).
- Servicio: `caddy` en `docker-compose.yml` publica 80/443.
- Reverse proxy:
  - `ADL_PRIMARY_DOMAIN` → `adl-web:3000`
  - `ADL_DASHBOARD_DOMAIN` → `adl-web:3000` (ruta /dashboard)
  - `ADL_API_DOMAIN` → `adl-gateway:4000`
- Redirect HTTP → HTTPS automático.
- Certs se almacenan en volúmenes `caddy_data` y `caddy_config`.

## Comandos útiles
- Aplicar cambios: `docker compose up -d caddy`
- Ver logs: `docker compose logs -f caddy`
- Probar localmente (una vez que DNS resuelva):
  - `curl -I https://$ADL_PRIMARY_DOMAIN`
  - `curl -I https://$ADL_DASHBOARD_DOMAIN/dashboard`
  - `curl -I https://$ADL_API_DOMAIN/health`

## Consideraciones
- No exponer puertos internos de servicios; todo tráfico externo via Caddy.
- Mantener UFW abierto solo en 80/443/22.
- Reemplazar email en Caddyfile por uno real para notificaciones de cert.


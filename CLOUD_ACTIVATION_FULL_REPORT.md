# Cloud Activation Full Report

## Cambios aplicados
- Firewall UFW actualizado con rangos oficiales Cloudflare y recargado.
- Caddyfile reescrito con dominios productivos y reversas:
  - Primario: adlsuite.com → adl-web:3000
  - Dashboard: dashboard.adlsuite.com → adl-web:3000
  - API: api.adlsuite.com → adl-gateway:4000
- Servicio caddy recreado con nueva config; certificados renovados automáticamente.

## Firewall (UFW)
```
Status: active
... Cloudflare ranges allowed ...
```

## Validación/Estado Caddy
- Caddyfile validado con `caddy:2` (docker run) → OK.
- Servicio `adl-caddy` en estado Started; auto TLS habilitado para dominios: adlsuite.com, dashboard.adlsuite.com, api.adlsuite.com.

## Pruebas HTTPS
- https://adlsuite.com → 200
- https://dashboard.adlsuite.com/login → 200
- https://api.adlsuite.com/health → 200 (401 esperado en raíz, health 200)

## Servicios principales
- adl-caddy: Started
- adl-web: Healthy
- adl-gateway: Healthy
- Otros core/engine servicios: Healthy (según `docker compose ps`).

## Pendientes / notas
- Ninguna incidencia abierta; Caddyfile puede formatearse con `caddy fmt --overwrite` opcional.

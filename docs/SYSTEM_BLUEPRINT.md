# ADL Suite – System Blueprint

Estado: VPS al 2025-12-26. Sin modificaciones aplicadas en esta documentación.

## Módulos y roles
- **adl-web (Next.js, 3000)**: Frontend público/pro BOE, consume gateway.
- **adl-gateway (Express, 4000)**: API/proxy; rutas `/api/subastas`, `/api/pharma`, `/api/boe`, proxy a otros servicios; API key + policy.
- **core-auth (Express, 4205)**: Autenticación; migraciones SQL; default role = `user`.
- **core-policy (Node, 4210)**: Evaluación de políticas; depende de DB/política local.
- **core-secrets (no visible en stack actual)**: Referido por brain para secretos; actualmente no responde (EAI_AGAIN).
- **postgres (5432)**: DB principal (`adl_core`) con esquemas boe/pharma/public.
- **redis (6379)**: Cache/cola, sólo interno.
- **adl-brain (4001)**: Orquestación/LLM; health ok; warnings por secretos ausentes (usa fallback).
- **adl-executor (4002)**: Ejecutor de tareas; health ok.
- **adl-knowledge (4004)**: Ingest/knowledge; health ok; recibe POST ingest (404 en endpoint específico).
- **adl-monitor (4003)**: Monitor/health pings.
- **Scraper/Normalizers** (boe/pharma raw/normalizer) y **adl-data-analyst**: No corriendo en compose actual; scripts TS build a dist.
- **Legacy** `_graveyard/boe-legacy/engines-scraper`: Antiguo scraper BOE; no en producción.

## Data flows (alto nivel)
- Web → Gateway (HTTP 4000) → DB (Postgres) o proxys internos.
- Gateway rutas `/api/subastas`, `/api/pharma`, `/api/boe` conectan a Postgres `adl_core` (esquemas boe_prod, pharma_*).
- Auth/Policy: gateway aplica API key + eval policy en core-policy; core-auth gestiona usuarios en `public.users`.
- Brain/Executor/Knowledge/Monitor: servicios internos con health checks; brain intenta leer secretos y producir respuestas (mock cuando falla secrets).
- Redis: usado por gateway/policy para rate limiting/otros (según env), pero no expuesto.
- Capa proxy externa: Caddyfile existe, pero **no hay proceso caddy activo**, por lo que 80/443 no sirven tráfico; acceso directo sólo a 4000 (si firewall permitiese).

## Estados (producción vs pausado vs legacy)
- Producción activa hoy: adl-gateway, adl-web, core-auth, core-policy, postgres, redis, adl-brain, adl-executor, adl-knowledge, adl-monitor.
- Pausado/no en compose: adl-boe-raw-scraper, adl-boe-normalizer, adl-df-pharma-raw, adl-df-pharma-normalizer, adl-data-analyst.
- Legacy: `_graveyard/boe-legacy/engines-scraper`.
- Proxy externo/TLS: ausente (caddy no corre) → adlsuite.com 443 refused.

## Observaciones críticas
- GitHub fuente de verdad: core-auth aún no existe en GitHub (repo local), varios normalizers sin remote.
- Exposición pública: sólo 4000 expuesto; 80/443 no atendidos.
- Secretos: brain advierte EAI_AGAIN core-secrets; usa fallback env.
- Default role en auth ahora `user`.



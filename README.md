# ADL Suite v5 - Fase 2

Ecosistema generado en `/opt/adl-suite` listo para orquestar servicios principales, engines y core, con Docker Compose.

## Servicios
- Gateway (4000): proxy y rate limiting
- Brain (4001): orquestador de tareas y registry
- Executor (4002): sandbox de comandos/FS/docker/template
- Monitor (4003): monitoriza contenedores y reinicia fallos
- Knowledge (4004): RAG con pgvector, rutas /embed y /query
- Web (3000): Next.js 14 landing + dashboard placeholder
- Engines: trading (4101), solvency (4102), scraper (4103), npl (4104), commerce (4105), startups (4106), daas (4107), content (4108), phonefarm (4109)
- Core: scheduler (4201), secrets (4202), pipeline (4203)
- Infra: postgres (5432), redis (6379)

## Uso rápido
```bash
cd /opt/adl-suite
# Construir y levantar
docker compose up -d
# Ver estado
docker ps
```

Healthchecks: cada servicio expone `/health` y `/info`. Gateway requiere `x-api-key` en rutas proxied; `/health` y `/info` son libres.

## Variables de entorno
Ver `.env.example`. Valores por defecto en compose: `GATEWAY_API_KEY=dev-key`, `KNOWLEDGE_DATABASE_URL=postgres://adl:adlpass@postgres:5432/adl_knowledge`.

## Notas de seguridad
- Executor limita comandos a lista blanca y sandbox FS en `/opt/adl-suite`.
- Gateway aplica API key y rate limiting global.
- Ajustar credenciales/postgres/redis en producción.

## Mejoras Fase 2
- Sandbox reforzado en Executor (whitelist, límites de recursos, uid/gid nobody, cap_drop, no-new-privileges).
- Secrets manager AES-256-GCM con volumen dedicado (`secrets-data`) y cliente compartido.
- Métricas Prometheus en todos los servicios; logs JSON en `/opt/adl-suite/logs/service-logs`.
- Monitor genera diagnósticos en `/opt/adl-suite/diagnostics` y métricas de contenedores en `/opt/adl-suite/logs/metrics.log`.
- Librerías compartidas: logging, metrics, env loader, http client con retry, cola in-memory, validador Zod.
- Gateway expone `/diagnostics` agregado; Brain usa cola compartida y expone `/tasks/queue`.
- Pipeline y Scheduler con validación y callbacks HTTP; pipelines base para ingestion/ETL/embeddings.

## Documentación adicional
- `TECHNICAL_OVERVIEW.md`
- `SERVICE_MAP.md`
- `EXECUTOR_SECURITY.md`
- `LOGGING_OVERVIEW.md`

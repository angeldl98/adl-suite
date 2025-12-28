# ADL Suite v5 - Technical Overview (Phase 2)

## Arquitectura
- Edge: `adl-gateway` (reverse proxy, rate limiting, API key, diagnostics, metrics)
- Control: `adl-brain` (orquestador), `adl-executor` (sandbox), `adl-monitor` (auto-heal), `adl-knowledge` (RAG/pgvector)
- Core: `core-scheduler` (cron), `core-secrets` (AES-256 store), `core-pipeline` (pipelines genéricos)
- Engines: trading, solvency, scraper, npl, commerce, startups, daas, content, phonefarm
- Frontend: `adl-web` (Next.js dashboard/landing)
- Infra: Postgres 15, Redis 7

## Librerías compartidas (`/opt/adl-suite/libs`)
- `logging.ts`: Winston JSON, rota a `/opt/adl-suite/logs/service-logs/<service>.log`
- `metrics.ts`: Prometheus registry + endpoint
- `env.ts`: loader simple con fallback y validación
- `http-client.ts`: Axios preconfigurado + backoff
- `retry.ts`: reintentos exponenciales
- `queue.ts`: cola in-memory con EventEmitter (usada en Brain)
- `validation.ts`: helpers para validar payloads con Zod
- `secrets-client.ts`: cliente HTTP para `core-secrets`

## Seguridad
- Executor: sandbox `/opt/adl-suite/sandbox`, comandos en whitelist, límites de tiempo/buffer, uid/gid `nobody`, sin shell, `security_opt no-new-privileges` y `cap_drop ALL` en Docker.
- Gateway: API key + rate limiting; endpoints de salud/diagnóstico abiertos.
- Secrets: almacenamiento cifrado AES-256-GCM en volumen `secrets-data` con master key env.

## Observabilidad
- `/metrics` en todos los servicios (Prometheus).
- Logs JSON estructurados en `/opt/adl-suite/logs/service-logs`.
- Métricas de contenedores en `/opt/adl-suite/logs/metrics.log`.
- Diagnósticos en `/opt/adl-suite/diagnostics/{service-status,container-status,resource-usage}.json`.

## Pipelines y Scheduler
- `core-pipeline`: define pipelines (ingestion/etl/embeddings placeholders) y ejecuta steps con logging.
- `core-scheduler`: registra tareas con cron y callback HTTP; valida payloads; integra con monitor opcionalmente.

## Datos y Volúmenes
- `pgdata`: Postgres
- `secrets-data`: secretos cifrados
- `logs-data`: logs/metrics compartidos
- `sandbox` bind para executor

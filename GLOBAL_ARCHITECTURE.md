# ADL Suite v5 - Arquitectura Global

Componentes principales:
- Edge: adl-gateway (API, rate limiting, auth, policy integration)
- Control: adl-brain (orquestación/agents), adl-executor (sandbox), adl-monitor (auto-heal), adl-knowledge (RAG), core-policy (OPA-lite), core-dag (DAG engine), core-eventbus (eventos)
- Core: core-scheduler (cron), core-secrets (vault AES), core-pipeline (pipelines), core-dag (DAGs), core-eventbus (bus de eventos)
- Engines: trading, solvency, scraper, npl, commerce, startups, daas, content, phonefarm
- Frontend: adl-web (Next.js dashboard)
- Infra: Postgres 15, Redis 7
- Observabilidad: métricas Prometheus en todos los servicios, logs JSON en `/opt/adl-suite/logs/service-logs`, diagnósticos en `/opt/adl-suite/diagnostics`

Red y volúmenes:
- Red: `adl-net`
- Volúmenes: `pgdata`, `secrets-data`, `logs-data`, binds `sandbox`, `data/dags`, `data/dag-runs`, `data/policy-engine`, `diagnostics`

Nuevos (F4.2/F4.5):
- `core-dag` (4211): registro/validación/ejecución de DAGs, métricas, diagnósticos y runs persistidos.
- `core-eventbus` (4212): bus de eventos en Redis Streams, DLQ, publish/subscribe/poll/ack/replay.
- Integración de policy engine con DAG y event bus (checks por nodo/evento).
- `core-adlscript` (4213): DSL interno, registro/validación/ejecución de scripts con integración a Brain, Executor (sandbox), DAG, Pipeline, Scheduler y Event Bus; métricas `scripts_run_total`, `script_failures_total`, diagnósticos `adl-scripts-status.json`.
- Agents 2.0 en `adl-brain`:
  - Nuevos agentes: critic, verifier, builder, deployment, memory.
  - Workflows publican eventos `brain.tasks`, `brain.decisions`, `brain.errors`, `brain.deployments`.
  - Métricas específicas de agentes y diagnósticos `agents-status.json`.
- Dashboard Enterprise (F4.6):
  - Rutas `/dashboard/*` protegidas por token (`/login` → cookie `adl_auth`).
  - Secciones: Overview, Services, Engines, Brain & Agents, DAGs & Pipelines, Event Bus, ADL-Script, Diagnostics, Logs.
  - Usa `/api/services`, `/api/diagnostics`, `/api/logs` y endpoints core (`core-dag`, `core-adlscript`, `adl-brain`).

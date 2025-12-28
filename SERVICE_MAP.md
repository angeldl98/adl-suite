# Service Map (Phase 2)

| Servicio           | Puerto | Descripción |
|--------------------|--------|-------------|
| adl-gateway        | 4000   | Reverse proxy, rate limiting, API key, diagnostics |
| adl-brain          | 4001   | Orquestación de tareas, discovery, cola interna |
| adl-executor       | 4002   | Ejecución sandbox, FS limitado, docker wrapper |
| adl-monitor        | 4003   | Monitor de contenedores, auto-restart, métricas/logs |
| adl-knowledge      | 4004   | RAG básico, pgvector, /embed /query |
| adl-web            | 3000   | Next.js landing/dashboard |
| core-scheduler     | 4201   | Cron de tareas con callback HTTP |
| core-secrets       | 4202   | Almacén cifrado AES-256-GCM (/get /set /list) |
| core-pipeline      | 4203   | Motor de pipelines con steps y runs |
| core-adlscript     | 4213   | DSL interno y runtime de scripts |
| core-dag           | 4211   | DAG engine (registro/ejecución de flujos) |
| core-eventbus      | 4212   | Event bus (Redis Streams) |
| engine-trading     | 4101   | OMS + riesgo + portfolio (Postgres + EventBus) |
| broker-sim         | 4314   | Broker papel determinístico (consume trading.order.sent) |
| reconciler         | 4315   | Reconciliación broker-agnóstica (reporta mismatch) |
| broker-alpaca      | 4316   | Broker Alpaca PAPER (validación de credenciales y conectividad) |
| engine-solvency    | 4102   | Engine placeholder |
| engine-scraper     | 4103   | Engine placeholder |
| engine-npl         | 4104   | Engine placeholder |
| engine-commerce    | 4105   | Engine placeholder |
| engine-startups    | 4106   | Engine placeholder |
| engine-daas        | 4107   | Engine placeholder |
| engine-content     | 4108   | Engine placeholder |
| engine-phonefarm   | 4109   | Engine placeholder |
| postgres           | 5432   | Base de datos (pgvector) |
| redis              | 6379   | Cache/cola |

Red: `adl-net` (bridge). Volúmenes: `pgdata`, `secrets-data`, `logs-data`, bind `/opt/adl-suite/sandbox`.

Notas dashboard:
- Rutas internas admin: `/dashboard/*` protegidas por token (`/login` → cookie `adl_auth`), vistas de servicios, engines, brain/agents, DAGs, Event Bus, ADL-SCRIPT, diagnostics, logs.

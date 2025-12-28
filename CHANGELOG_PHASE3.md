# CHANGELOG Phase 3

## 2025-12-11
- Added observability base services:
  - `core-metrics` (Prometheus-compatible /metrics, ingest endpoints, gauges/counters/histograms).
  - `core-tracing` (span ingest, trace storage, /view by trace_id, new-trace generator).
  - `core-observability` (aggregated status via docker ps + monitor logs, /status, log intake).
- Updated `docker-compose.yml` to run the new services on adl-net with healthchecks.
- Added tracing helper `libs/trace.ts` and integrated gateway to propagate `x-trace-id` to downstream services.
- Rebuilt and deployed gateway with trace middleware.
- All containers healthy after deployment; E2E suite `npm run test:e2e` passes.
- Logs: start recorded in `/opt/adl-suite/logs/autonomous/phase3.log`.

## 2025-12-11 (Phase3-2 Autoscaler MVP)
- Added `core-autoscaler` (port 4313) with Docker socket access and policies:
  - Scale up if CPU>75%, RAM>75%, RPS>20, or backlog increasing; cooldown 30s; min 1 instance.
  - Scale down if CPU<40%, RPS<5, backlog<=0 after cooldown.
  - Uses Docker stats + core-metrics (/metrics) + health probes; spawns containers as `<engine>-sc-<timestamp>` on adl-net with alias.
- Gateway now fetches `/upstreams` from autoscaler and balances engine routes (`/engine-*`) dynamically; still respects trace-id propagation and API key/policy guard.
- `core-observability` mounts docker.sock and shows containers in `/status`; receives autoscaler decision logs via `/log`.
- Load simulation: backlog spikes for engine-trading → spawned `engine-trading-sc-...`; low-load → scaled down safely; events logged in `/opt/adl-suite/logs/autonomous/phase3.log` and observability intake.
- E2E suite re-run after changes: passed (`docker exec adl-brain npm run test:e2e`).

## 2025-12-11 (Phase3-3 Agents - propagation)
- Shared agent module at `agent/agent.ts` for health/anomaly/scale signals with autoscaler & observability integration.
- Integrated agents into engines: trading, solvency, scraper, commerce, content, daas, npl, phonefarm, startups.
- Dockerfiles now copy agent; tsconfig includes agent; packages include `uuid` + `@types/uuid`.
- core-autoscaler consumes `agent-event` signals for qualitative triggers; core-observability surfaces `agents` in `/status` and logs.
- Health reports every 15s per engine using `snapshotHost`; autoscaler/observability receive structured JSON.
- E2E suite rerun after propagation: passed.

## 2025-12-11 (Phase3-4 Core Insights - collectors + summary)
- Added microservice `core-insights` (port 4314): collects from core-observability (/status), core-autoscaler (/state), agent logs, observability log ring; computes engine health summary.
- Endpoints: /health, /summary (live), /insights|/engine/:name|/recommendations currently stubbed pending next phase.
- Periodic refresh every 15s; pushes errors to core-observability /log.
- Dockerfile installs curl for healthcheck; volume mount `/opt/adl-suite/logs/observability` read-only.
- docker-compose updated with core-insights service and healthcheck.
- E2E suite re-run after deployment: passed.
- Completed Phase3-4 core-insights endpoints: /insights (global view with anomalies/trends), /engine/:name (per-engine history, anomalies, decisions, snapshots), /recommendations (capacity hints, global status). Logs to core-observability with type insight.
- Maintains /summary stable; periodic refresh keeps in-memory history for last snapshots/agents/decisions.
- Healthcheck and curl installed; volume mount observability logs.
- Phase3-6: Added alerting & predictive layer in core-insights.
  - New endpoints: /alerts, /predict, /engine/:name/predict (alerts/predictions logged to core-observability with trace-id when available).
  - Rule-based alerts: high CPU, backlog rise, degraded agent health, missing heartbeats, autoscaler flapping. Rolling in-memory window.
  - Predictions: simple linear forecasts for backlog (5 min) + CPU trend and risk level.
  - Integrated into periodic refresh using existing collectors/history; keeps /summary and previous endpoints stable.

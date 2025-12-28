# Event Bus (core-eventbus)

Servicio: `core-eventbus` (4212) usando Redis Streams (adl-redis).

Formato de evento:
```json
{
  "id": "<uuid>",
  "topic": "engine.trading.signal",
  "type": "SIGNAL",
  "source": "engines.trading",
  "timestamp": "<ISO>",
  "payload": {"...": "..."},
  "meta": {
    "correlationId": "<uuid>",
    "causationId": "<uuid|null>",
    "traceId": "<uuid>",
    "retryCount": 0
  }
}
```

Endpoints:
- POST `/event/publish` { topic, type, payload, meta?, source }
- POST `/event/subscribe` { service, group, topics[] }
- POST `/event/poll` { service, group, topics[], count?, blockMs? }
- POST `/event/ack` { topic, group, id, moveToDlq?, reason? }
- POST `/event/replay` { topic, start?, end?, count? }
- GET `/event/dlq/:topic`
- `/health`, `/info`, `/metrics`

DLQ:
- Se mueve a `<topic>.dlq` cuando `moveToDlq=true` en ack.

Integraciones previstas:
- Brain: publica task/plan/exec/review events; puede consumir señales/alertas.
- Engines: publican señales (trading), scores (solvency), findings (scraper/startups/etc.).
- Monitor: publica `monitor.alerts`.
- Scheduler: publica `scheduler.events`; puede disparar DAGs/cron via eventos.
- Pipeline: emite `pipeline.*` en transiciones.

Cliente compartido (`libs/eventbus-client.ts`):
- `publishEvent(topic, type, payload, meta?, source?)`
- `subscribeToTopics(service, group, topics)`
- `pollEvents(service, group, topics, options?)`
- `ackEvent(topic, group, id, moveToDlq?, reason?)`

Métricas Prometheus:
- `eventbus_published_total`, `eventbus_consumed_total`, `eventbus_dlq_total`, `eventbus_publish_duration_seconds`

Diagnóstico:
- `/opt/adl-suite/diagnostics/eventbus-status.json`

Topics ejemplo:
- brain.tasks, brain.decisions
- engine.trading.signals, engine.solvency.scorings, engine.startups.findings, engine.scraper.events
- pipeline.events, scheduler.events, monitor.alerts, system.logs

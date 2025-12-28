# ADL-SCRIPT (F4.5)

## Objetivo
DSL interno para automatizar flujos entre Brain, Executor (sandbox), DAG Engine, Pipeline Engine, Scheduler, Event Bus y Policy Engine. Solo se ejecuta en `core-adlscript` y delega ejecución sensible al sandbox de `adl-executor`.

## Estructura de script
```json
{
  "version": "1.0",
  "name": "daily_trading_pipeline",
  "steps": [
    { "id": "fetch", "action": "http.call", "service": "engines.trading", "endpoint": "/data/fetch", "method": "POST", "params": { "symbols": ["AAPL"] } },
    { "id": "run_strategy", "action": "brain.agent", "agent": "ExecutionAgent", "inputFrom": "fetch" },
    { "id": "store", "action": "pipeline.store", "inputFrom": "run_strategy", "target": "results.daily" },
    { "id": "notify", "action": "eventbus.publish", "topic": "trading.strategy.executed", "payloadFrom": "run_strategy" }
  ]
}
```

Campos clave: `id`, `action`, `inputFrom/payloadFrom`, `service/serviceUrl`, `endpoint`, `method`, `params`, `agent`, `dagId`, `pipeline`, `target`, `topic`, `cron`, `code`, `context`. Si `params` se pasa en `/script/run`, queda accesible como paso `inputFrom: "params"`.

## Acciones soportadas
- `http.call`: llamada a servicios internos (usa mapa de hosts conocido; soporta `serviceUrl` explícito).
- `brain.agent`: envía tareas a Brain `/tasks`.
- `pipeline.run` / `pipeline.register` / `pipeline.store`: integra con Pipeline Engine o persiste resultados en disco.
- `dag.run`: llama a Core DAG `/dag/run/:id`.
- `eventbus.publish`: publica en Core Event Bus.
- `schedule.register`: registra job en Scheduler apuntando a `/script/run`.
- `transform.*`: `transform.pass`, `transform.pick` (array de claves), `transform.merge`.
- `exec.sandbox`: escribe archivo en sandbox y lo lee con Executor (safe, sin shell abierto, cat controlado).
- `enforce.policy`: valida contexto con Policy Engine por paso.

## Runtime
- Valida con schema (Zod), resuelve dependencias por `inputFrom`/`payloadFrom` (detecta ciclos). Pasos listos se ejecutan en paralelo dentro del batch.
- Retries con backoff (3 intentos), timeout configurable por paso. Adjunta `correlationId`, `traceId`, timestamps.
- Eventos al Event Bus: `script.started`, `script.step.started`, `script.step.completed`, `script.failed`, `script.completed`.
- Métricas Prometheus: `scripts_run_total`, `script_failures_total`, `script_step_duration_seconds`, `script_runtime_seconds`.
- Diagnóstico: `/opt/adl-suite/diagnostics/adl-scripts-status.json` (última ejecución).
- Policy: `/script/run` ejecuta check con Policy Engine (contexto `script.run`), y pasos pueden usar `enforce.policy`.
- Parallel ready steps + outputs accesibles por `inputFrom`/`payloadFrom`; `params` iniciales disponibles como entrada.

## API (core-adlscript)
- `POST /script/validate` → valida script.
- `POST /script/register` → guarda en `/opt/adl-suite/data/adl-scripts/<id>.adlscript` y `registry.json`.
- `GET /script/list` → lista registro.
- `GET /script/detail/:id` → contenido del script.
- `POST /script/run` → ejecuta script (por id o inline).
- Salud/Info/Metrics: `/health`, `/info`, `/metrics`.

## Integraciones
- Brain: ruta `/brain/script/run` delega en core-adlscript; agentes Builder/Verifier/Critic soportan ADL-SCRIPT.
- Executor: `exec.sandbox` usa `/executor/fs-write` + `/executor/run` (sandbox).
- DAG: acción `dag.run`.
- Pipeline: acciones `pipeline.*`.
- Scheduler: `schedule.register` crea cron jobs hacia core-adlscript.
- Event Bus: eventos de runtime + acciones de publicación.
- Policy: `enforce.policy` por paso.

## Seguridad
- Ejecución confinada a sandbox de Executor para acciones `exec.sandbox`.
- Policy Engine puede bloquear acciones críticas.
- Sin llamadas a LLM externos; adaptadores son placeholders.

## Ejemplo mínimo de registro y ejecución
```
POST /script/register { "id":"demo", "version":"1.0", "name":"demo", "steps":[{"id":"ping","action":"http.call","service":"core-eventbus","endpoint":"/health","method":"GET"},{"id":"notify","action":"eventbus.publish","topic":"demo.done","inputFrom":"ping"}] }
POST /script/run { "id":"demo" }
```


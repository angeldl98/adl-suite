# ADL Brain - Agents 2.0

## Agentes
- RoutingAgent: decide flujo y prioridad para la tarea.
- PlanningAgent: genera planes y riesgos iniciales (placeholder LLM interno).
- BuilderAgent: propone cambios de código/config/DAGs (sin llamadas externas).
- ExecutionAgent: ejecuta acciones simples o simula ejecución coordinada.
- VerifierAgent: valida código (build/noEmit), DAGs/pipelines y configs.
- CriticAgent: detecta brechas/riesgos y sugiere mitigaciones.
- ReviewAgent: resume resultados y próximos pasos.
- DeploymentAgent: orquesta build/deploy/rollback con chequeo de políticas y logs.
- MemoryAgent: resume patrones desde diagnósticos/logs y guarda en `/opt/adl-suite/data/brain-memory/`.

## Orquestación
- Flujo complejo (por defecto): routing → planner → builder → verifier → critic → review → (deployment si aplica).
- Se pueden inyectar workflows custom en el payload (`workflow`).
- Todas las interacciones registran:
  - Eventos en el Event Bus: `brain.tasks`, `brain.decisions`, `brain.errors`, `brain.deployments`.
  - Logs JSON (`/opt/adl-suite/logs/service-logs/adl-brain.log`).
  - Métricas Prometheus: `brain_tasks_processed_total`, `brain_tasks_by_agent_total`, `brain_agent_failures_total`, `brain_agent_duration_seconds`, `brain_tasks_in_queue`.
  - Diagnóstico en `/opt/adl-suite/diagnostics/agents-status.json`.

## Integraciones
- Policy Engine: chequeo en creación/procesamiento de tareas y en despliegues.
- Event Bus: publish/subscribe vía `libs/eventbus-client`.
- Knowledge: MemoryAgent puede ingestar resúmenes en `adl-knowledge` (opcional).
- Scheduler/Pipeline/Engines: consumidores/productores de eventos (`engine.*`, `scheduler.events`, `pipeline.events`).

## Endpoints relevantes
- `POST /tasks` enqueue de tareas con validación de política.
- `GET /tasks/next` procesa el siguiente workflow.
- `GET /tasks/queue` snapshot de cola.
- `GET /agents/status` actividad reciente de agentes.
- `POST /brain/deploy/service` build/deploy (dry-run por defecto).
- `POST /brain/deploy/rollback` rollback (dry-run por defecto).

## Observabilidad
- `/metrics` expone métricas Prometheus (incluye Agents 2.0).
- Logs JSON con correlationId/traceId.
- `agents-status.json` y memorias en `/opt/adl-suite/data/brain-memory/`.

## Limitaciones actuales / TODO
- LLM Adapter es placeholder (sin llamadas externas).
- DeploymentAgent ejecuta comandos en dry-run por defecto; requiere aprobación para despliegues reales.
- VerifierAgent hace validaciones ligeras; integrar suites de pruebas completas en fases siguientes.


# DAG Engine (core-dag)

Servicio: `core-dag` (puerto 4211)
Rutas:
- POST `/dag/register` (crea/actualiza DAG)
- GET `/dag/list`
- GET `/dag/detail/:id`
- POST `/dag/run/:id` (trigger manual, body opcional { source })
- GET `/dag/runs/:id` (últimos 20 runs)
- GET `/dag/run-status/:runId`
- `/health`, `/info`, `/metrics`

Almacenamiento:
- Definiciones: `/opt/adl-suite/data/dags/<dagId>.json`
- Runs: `/opt/adl-suite/data/dag-runs/<dagId>/<runId>.json`
- Diagnóstico: `/opt/adl-suite/diagnostics/dag-status.json`

Esquema de DAG:
- id, name, description
- nodes: { id, type (extractor|transformer|loader|agent-call|decision-node|notifier), service, endpoint, next[], retries?, backoffMs?, method? (GET/POST) }
- triggers: { on_schedule, on_event }

Validación:
- Referencias de nodos y detección de ciclos (DFS).

Ejecución:
- Orden topológico (indegree) con retries/backoff por nodo.
- Estados por nodo: pending/running/success/failed/skipped (skipped no usado en v1).
- Run status: running/success/failed/partial.
- Política: antes de cada nodo se consulta core-policy (service_access/pipeline_permissions).
- Llamadas HTTP a servicios mapeados por nombre (`engine-scraper`, `core-pipeline`, etc.) con puertos conocidos; método POST por defecto, GET opcional.

Métricas Prometheus:
- `dag_runs_total`
- `dag_run_duration_seconds`
- `dag_node_success_total`
- `dag_node_failures_total`

Integraciones:
- Scheduler puede invocar `/dag/run/:id` para jobs cron.
- Pipeline/Brain pueden registrar/ejecutar DAGs vía API.
- Policy engine consulta en ejecución de cada nodo.

Ejemplo de DAG (sample_dag):
- extract (engine-scraper /health, GET) -> transform (core-pipeline /health, GET) -> load (engine-npl /health, GET)

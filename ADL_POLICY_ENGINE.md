# ADL Policy Engine (OPA-lite)

Ubicación: `core/core-policy`
Puerto: `4210`
Datos: `/opt/adl-suite/data/policy-engine/policies.json`
Logs: `/opt/adl-suite/logs/service-logs/core-policy.log`

## Endpoints
- `POST /policy/evaluate` { context: { route, role, apiKeyRole, service, targetService, pipeline, dataTag } }
- `GET /policy/list`
- `POST /policy/add`
- `POST /policy/update`
- `POST /policy/delete`
- `GET /health`, `GET /info`, `GET /metrics`

## Formato de política
```json
{
  "id": "gateway-route-protection",
  "type": "route_permissions",
  "match": { "route": "/engine/trading/**" },
  "allow": ["admin", "service"],
  "deny": ["read-only"],
  "description": "Protege rutas del engine trading"
}
```
Tipos soportados: `service_access`, `route_permissions`, `data_movement`, `pipeline_permissions`.

## Evaluación
- Se busca la primera política que haga match (minimatch para rutas).
- Roles evaluados: `role` o `apiKeyRole` (default `read-only`).
- `deny` gana sobre `allow`. Si no hay match → allow por defecto.
- Cada decisión se audita en logs JSON.

## Integraciones
- **Gateway**: middleware previo al proxy llama a `/policy/evaluate` con ruta y roles; si deny → 403.
- **Brain**: antes de encolar o despachar tareas se evalúa `pipeline_permissions` / `service_access`; si deny → 403.

## Salud y observabilidad
- Healthcheck en `/health` usado por Docker Compose.
- Métricas Prometheus en `/metrics`.
- Logs JSON estructurados vía Winston.

## Production Policy Examples
- `engine-direct-access`: `/engine/**` → allow `admin`/`service`, deny `read-only`.
- `dashboard-admin-only`: `/dashboard/**` → allow solo `admin`.
- `pipeline-deployments`: pipeline `deploy` → allow `admin`/`service`, deny `read-only`.
- `pipeline-scripts`: pipeline `scripts` → allow `admin`/`service`.
- Mantén políticas en `/opt/adl-suite/data/policy-engine/policies.json` y actualízalas vía API para auditoría.

## Volúmenes
- `secrets-data` (heredado), `logs-data` compartido.
- Policies persistidas en `policies.json` (mounted bind en compose).

## Notas
- Política por defecto permite si no hay match (ajustable en futuras fases a deny-by-default si se desea).
- Compatible con extensión futura a mTLS/OPA formal y firmas de políticas.

# ADL Suite v5 - Enterprise Dashboard (F4.6)

## Secciones
- Overview: métricas resumidas (servicios, engines, última ejecución ADL-SCRIPT, Brain/Event Bus status).
- Services: tabla con nombre, tipo, puerto, estado (health), links a health/metrics/info.
- Engines: tarjetas por engine con estado y accesos directos.
- Brain & Agents: estado de agentes desde `agents-status.json`.
- DAGs & Pipelines: listado desde core-dag (`/dag/list`) y detalle/runs del primer DAG disponible.
- Event Bus: topics/DLQ desde `eventbus-status.json`.
- ADL-SCRIPT: listado de scripts (`/script/list` core-adlscript) y ejecución manual via `/brain/script/run`.
- Diagnostics: renderizado de archivos en `/opt/adl-suite/diagnostics`.
- Logs & Metrics: lista archivos en `/opt/adl-suite/logs/service-logs`, tail de últimos 200 registros.

## Endpoints usados
- Internos Next (api): `/api/services`, `/api/diagnostics`, `/api/logs`, `/api/auth`.
- Servicios backend: `core-dag`, `core-adlscript`, `adl-brain` (`/brain/script/run`), health de cada servicio.

## Auth
- Middleware protege `/dashboard/*`. Se requiere cookie `adl_auth` seteada via `/login` (POST `/api/auth` con token igual a `ADMIN_TOKEN` env, default `admin`).

## Layout/UI
- Sidebar con secciones; topbar con entorno y reloj.
- Estilos en `app/globals.css` (sin Tailwind).

## Extensión
- Añadir charts consumiendo `/metrics`.
- Activar estado “All Healthy/Degraded” usando diagnósticos completos.
- Mejorar visualización de DAG (gráficos) y EventBus (streams/lag).


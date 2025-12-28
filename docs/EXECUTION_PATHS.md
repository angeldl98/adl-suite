# ADL Suite – Execution Paths (Single-Path Mapping)

Sin cambios de código; solo documentación basada en archivos y compose actuales.

## Principios aplicados
- Una orden → una ruta válida → BOOT_OK o BOOT_FAIL.  
- Sin bifurcaciones por “mode/env” salvo configuración explícita de endpoints protegidos.

## Servicios en producción (compose adl-infra)

- **adl-gateway (Express, 4000)**  
  - Scripts: `dev` (ts-node src/index.ts), `build`, `start` (node dist/src/index.js).  
  - Dockerfile: build (tsc) → CMD `node dist/src/index.js`.  
  - Camino de ejecución único: boot logs, carga API key/secret, aplica rate-limit, protege rutas excepto health/metrics; policy eval obligatoria (sin allow-on-failure). Proxies definidos en `routes.ts`.  
  - Entradas: HTTP 4000; comparten trace middleware; BOOT_START/BOOT_OK en logs.

- **adl-web (Next.js, 3000)**  
  - Scripts: `dev`, `build`, `start` (Next start).  
  - Dockerfile: build stage → runner CMD `npm run start`.  
  - Camino: Next server sirviendo app router (BOE). Sin bifurcaciones más allá de rutas Next.

- **core-auth (Express, 4205)**  
  - Scripts: `build`, `start` (node dist/index.js).  
  - Dockerfile: build tsc → CMD node dist/index.js.  
  - Camino: BOOT_START → valida env (POSTGRES_*), runMigrations (0001/0002/0003) → BOOT_OK y escucha 4205. Sin loops ni fallbacks; error -> BOOT_FAIL exit(1).

- **core-policy (Node, 4210)**  
  - Construido desde `core/core-policy` (Dockerfile multistage).  
  - Camino: npm install → build → CMD (node dist/index.js). Policy eval endpoint usado por gateway; healthcheck en compose.  
  - Sin bifurcaciones conocidas (no env modes en patrón scan).

- **adl-brain (Node, 4001)**  
  - Dockerfile usa libs + SERVICE_PATH; CMD `node dist/src/index.js`.  
  - Logs: intenta leer core-secrets; si falla, usa fallback env/mocks (warning). Ejecuta “agents” pero termina; health endpoint.  
  - Multipath: fallback a “offline-mock” cuando secrets no disponibles.

- **adl-executor (Node, 4002)**  
  - Dockerfile similar; health polling continuo.  
  - Camino único: arranca, expone /health, sin bifurcaciones detectadas en logs; código no inspeccionado a detalle.

- **adl-knowledge (Node, 4004)**  
  - Camino: health; recibe ingest (404 en ruta específica). No se ven bifurcaciones en logs.

- **adl-monitor (Node, 4003)**  
  - Health pings; camino único.

- **postgres (5432)**  
  - Imagen oficial. Datos en `adl_core`.

- **redis (6379)**  
  - Imagen oficial; solo interno.

## Servicios no corriendo / pausados
- **adl-boe-raw-scraper**: Scripts `start` (ts-node manual_scrape), `scrape:cron`, `normalize`. Dockerfile runtime usa `dist/main.js`. Single-path por script; no compose activo.
- **adl-boe-normalizer**: TSC output en `dist`; scripts no listados (package.json). Pausado.
- **adl-df-pharma-raw / adl-df-pharma-normalizer**: Similar a normalizer RAW/DB→DB, con dist y node_modules untracked.
- **adl-data-analyst**: Plugins y materialización; no en compose actual.
- **_graveyard/boe-legacy/engines-scraper**: Legacy; múltiples scripts eliminados; no producción.

## Fork/Multipath hallazgos (rg)
- env usage general (process.env) en gateway, brain, policy, auth; no switches de “mode” activos salvo warnings brain (fallback mock).  
- Legacy/fallback palabras clave no encontradas como rutas activas en gateway (allow_on_failure removido).  
- Brain: fallback a mock si secrets no disponibles (comportamiento actual).

## Recomendación de single-path pendiente
- Activar reverse proxy (caddy/nginx) con BOOT logs y fail-fast en caso de cert/port bind.  
- Revisar brain para eliminar fallback a mock en producción (secret obligatorio) si se desea estricta single-path.
- Definir entrypoints y scripts claros para normalizers/raw/analyst y documentar si se ejecutan via cron/systemd.



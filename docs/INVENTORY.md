# ADL Suite – Inventario Completo (VPS)

**Ámbito:** Snapshot de `/opt/adl-suite` (VPS). Sin cambios de código ni servicios.

## Repositorios y estado Git

| Repo | Rama | Remote | Paridad origin | Observaciones / contaminación local |
| --- | --- | --- | --- | --- |
| adl-gateway | main | `angeldl98/adl-api` | En paridad main | Sin untracked |
| adl-infra | main | `angeldl98/adl-infra` | En paridad main | Sin untracked |
| adl-web | main | `angeldl98/adl-web` (remote muestra PAT del helper) | En paridad main | Sin untracked |
| core-auth | main | Remote apunta a `angeldl98/core-auth` (repo aún no existe) | **No paridad (local only)** | Repo recién inicializado en VPS; requiere crear/pushear |
| adl-boe-raw-scraper | master | (sin remote) | N/A | Limpio, sin untracked |
| adl-boe-normalizer | master | (sin remote) | N/A | Untracked: `dist/`, `node_modules/` |
| adl-df-pharma-raw | master | (sin remote) | N/A | Untracked: `dist/`, `node_modules/`; `package.json` modificado |
| adl-df-pharma-normalizer | master | (sin remote) | N/A | Untracked: `dist/`, `node_modules/`; `package.json` modificado |
| adl-data-analyst | master | (sin remote) | N/A | Limpio |
| _graveyard/boe-legacy/engines-scraper | main | `angeldl98/adl-scraper` | Divergente, ahead con cambios y dist/node_modules | Considerado legacy/archivado |

## Estructura superior relevante
- Raíz docs: varios reportes (BRAIN_DESIGN, SERVICE_MAP, etc.).
- `Caddyfile` presente pero sin servicio/contendedor caddy activo.
- `docker-compose.yml` (raíz) duplicado histórico; compose vigente bajo `adl-infra/`.
- Datos: `/opt/adl-suite/data` (locks/logs/secrets), `/logs`.

## Servicios/Componentes (por repo)
- **adl-infra:** Compose de stack principal (postgres, redis, core-auth, core-policy, adl-gateway, adl-web, adl-brain, adl-executor, adl-knowledge, adl-monitor). Sin caddy.
- **adl-gateway:** API/Proxy Express (4000).
- **adl-web:** Next.js app (3000) usada por caddy/gateway.
- **core-auth:** Servicio auth (4205) con migraciones SQL.
- **core-policy:** Servicio policy (4210) build desde `core/core-policy` vía compose.
- **adl-brain / adl-executor / adl-knowledge / adl-monitor:** Servicios internos node (puertos 4001/4002/4004/4003).
- **Scraper/Normalizers/Analyst:** `adl-boe-raw-scraper`, `adl-boe-normalizer`, `adl-df-pharma-raw`, `adl-df-pharma-normalizer`, `adl-data-analyst` (ejecutables/TS; no compose activo).
- **Legacy:** `_graveyard/boe-legacy/engines-scraper`.

## Estado de ejecución actual (docker)
Contenedores activos y healthy: adl-gateway (4000 expuesto), adl-web (3000 internal), core-auth (4205), core-policy (4210), adl-brain (4001), adl-executor (4002), adl-knowledge (4004), adl-monitor (4003), postgres (5432 expuesto), redis (6379 internal). Sin reverse proxy en 80/443.

## Dominio / Proxy
- DNS: adlsuite.com → 178.156.172.189.
- HTTPS falla desde fuera (connection refused) por ausencia de listener 80/443; Caddy no está corriendo.
- Caddyfile mapea adlsuite.com/api/dashboard a adl-web/adl-gateway.



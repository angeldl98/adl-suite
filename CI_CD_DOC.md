# CI/CD (Local) - ADL Suite v5

## Objetivos
- Ejecutar tests y builds locales para todos los servicios.
- Preparar despliegue en Docker Compose.
- Soportar rollback rápido con imágenes previas.

## Pipeline sugerido (local)
1) `npm install` en servicios modificados.
2) `npm run build` para asegurar que compilan (incluye core-dag, core-policy, gateway, brain, engines, core services, web).
3) `docker compose build` servicios cambiados.
4) `docker compose up -d` para actualizar contenedores.
5) Smoke tests:
   - Healthchecks (`/health`) de todos los servicios.
   - Métricas (`/metrics`) para observabilidad.
   - Para core-dag: registrar DAG de muestra y ejecutar run.
6) Si falla, rollback a imagen previa (`docker image ls` + `docker compose up -d` con etiqueta anterior).

## Testing por servicio
- core-dag: `npm run build`; pruebas manuales `POST /dag/register` y `POST /dag/run/:id` (dentro del contenedor o via red interna).
- core-policy: `npm run build`; validar `/policy/evaluate` con contextos de ejemplo.
- gateway: pruebas de auth+policy: llamar a rutas proxied con headers `x-api-key` y `x-role`.
- brain: enviar `/tasks` y verificar cola/ejecución con policy permitiendo.
- engines/core: health y métricas.
- web: `npm run build` (Next.js) y health `/api/health`.

## Deploy
- Comando estándar: `docker compose build <servicios>` seguido de `docker compose up -d <servicios>`.
- Reinicio completo: `docker compose down && docker compose up -d` (solo si se requiere).

## Artefactos
- Imágenes Docker etiquetadas `latest` (local). Para producción, etiquetar con commit/versión.
- Logs en `/opt/adl-suite/logs` y diagnósticos en `/opt/adl-suite/diagnostics` para post-mortem.

## Production deployment flow
1) `git tag vX.Y.Z && git push origin vX.Y.Z` (o usar fecha: `prod-YYYYMMDD`).
2) `npm install && npm run build` en servicios modificados.
3) `docker compose build --pull` para adl-web, adl-gateway, adl-brain, adl-knowledge, core-*.
4) `docker compose up -d` (o `docker compose up -d <svc>` para despliegue parcial).
5) Smoke tests:
   - `curl -f https://$ADL_API_DOMAIN/health`
   - `curl -f https://$ADL_PRIMARY_DOMAIN`
   - `curl -f https://$ADL_DASHBOARD_DOMAIN/dashboard`
   - Servicios internos: health/metrics vía red interna.
6) Si falla: `docker compose rollback` (si se usa plugin) o `docker compose up -d` con la etiqueta previa.

## Release notes
- Archivo: `/opt/adl-suite/releases/RELEASE_NOTES.log`
- Formato sugerido: `YYYY-MM-DD HH:MMZ | version | cambios breves`
- Añadir entrada al finalizar cada despliegue.

## DeploymentAgent
- Debe invocar el pipeline anterior (build → up → smoke tests).
- Operaciones esperadas:
  - `safe deploy`: build + up + smoke tests; si falla → rollback automático.
  - `rollback`: levantar la etiqueta previa registrada en release notes.

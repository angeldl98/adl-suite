# Logging & Observabilidad

- Logging estructurado (JSON) via Winston usando `libs/logging.ts` con defaultMeta `service`.
- Archivos: `/opt/adl-suite/logs/service-logs/<service>.log` (rotación simple por tamaño 5MB x3).
- Métricas Prometheus en `/metrics` para todos los servicios (libs/metrics.ts).
- Monitor escribe métricas de contenedor en `/opt/adl-suite/logs/metrics.log` y genera diagnósticos en `/opt/adl-suite/diagnostics/`.
- Gateway expone `/diagnostics` agregando `service-status.json`, `container-status.json`, `resource-usage.json`.
- Docker Compose monta volumen `logs-data` para compartir logs/metrics entre contenedores.

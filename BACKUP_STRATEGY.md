# BACKUP_STRATEGY

## Qué se respalda
- Bases de datos Postgres:
  - `adl_core`
  - `adl_knowledge` (incluye embeddings pgvector)
- Archivos de log: rotados vía logrotate (no incluidos en backup de BD).

## Ubicación
- Directorio: `/opt/adl-suite/backups`
- Nombres:
  - `adl_backup_knowledge_YYYYMMDD_HHMM.sql[.gz]`
  - `adl_backup_core_YYYYMMDD_HHMM.sql[.gz]`

## Cómo se genera
- Script: `/opt/adl-suite/scripts/backup_postgres.sh`
  - Usa `docker exec` sobre el contenedor `adl-postgres`.
  - Variables opcionales: `PG_CONTAINER`, `PG_USER`, `PG_PASSWORD`, `RETENTION_DAYS` (default 14), `COMPRESS` (default true).
- Programado con cron: `/etc/cron.d/adl-suite-backup` (03:00 diario).
- Log: `/opt/adl-suite/logs/service-logs/backup.log`

## Restaurar
1) Elegir archivo `.sql` o `.sql.gz` en `/opt/adl-suite/backups`.
2) Si está comprimido: `gunzip file.sql.gz`.
3) Restaurar dentro del contenedor Postgres:
   - `docker cp file.sql adl-postgres:/tmp/restore.sql`
   - `docker exec -e PGPASSWORD=$PG_PASSWORD adl-postgres psql -U $PG_USER -d <db_name> -f /tmp/restore.sql`
4) Reindexar/extensiones: pgvector ya incluido; no se requieren pasos extra.

## Retención
- Limpieza automática > `RETENTION_DAYS` (default 14).
- Ajustar retención cambiando variable o cron.

## Recomendaciones
- Copiar periódicamente el directorio `/opt/adl-suite/backups` a un almacenamiento externo seguro.
- Asegurar permisos: sólo root/ops debe leer los dumps.
- Verificar restauraciones en entorno de staging antes de usarlas en producción.


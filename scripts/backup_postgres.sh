#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/opt/adl-suite/backups"
PG_CONTAINER="${PG_CONTAINER:-adl-postgres}"
PG_USER="${PG_USER:-adl}"
PG_PASSWORD="${PG_PASSWORD:-${POSTGRES_PASSWORD:-adlpass}}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
COMPRESS="${COMPRESS:-true}"

timestamp="$(date +%Y%m%d_%H%M)"
knowledge_file="${BACKUP_DIR}/adl_backup_knowledge_${timestamp}.sql"
core_file="${BACKUP_DIR}/adl_backup_core_${timestamp}.sql"

mkdir -p "${BACKUP_DIR}"

echo "[$(date -Is)] Iniciando backup..."

docker exec -e PGPASSWORD="${PG_PASSWORD}" "${PG_CONTAINER}" pg_dump -U "${PG_USER}" adl_knowledge > "${knowledge_file}"
docker exec -e PGPASSWORD="${PG_PASSWORD}" "${PG_CONTAINER}" pg_dump -U "${PG_USER}" adl_core > "${core_file}"

if [ "${COMPRESS}" = "true" ]; then
  gzip -f "${knowledge_file}"
  gzip -f "${core_file}"
  knowledge_file="${knowledge_file}.gz"
  core_file="${core_file}.gz"
fi

find "${BACKUP_DIR}" -type f -mtime +"${RETENTION_DAYS}" -name "adl_backup_*" -print -delete

echo "[$(date -Is)] Backup completado: ${knowledge_file}, ${core_file}"


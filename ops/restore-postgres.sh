#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"

if [[ "${1:-}" != "--confirm-restore" || -z "${2:-}" ]]; then
  echo 'Usage: restore-postgres.sh --confirm-restore /secure/path/nexa-backup.dump' >&2
  exit 64
fi

backup_path="$2"
if [[ ! -r "$backup_path" ]]; then
  echo 'Backup file is not readable.' >&2
  exit 66
fi

pg_restore \
  --dbname="$DATABASE_URL" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  "$backup_path"

echo 'PostgreSQL restore completed. Run Prisma migration status and tenant-isolation tests before reopening traffic.'

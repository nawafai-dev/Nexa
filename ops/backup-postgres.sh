#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${NEXA_BACKUP_DIR:?NEXA_BACKUP_DIR is required}"

umask 077
mkdir -p "$NEXA_BACKUP_DIR"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_path="$NEXA_BACKUP_DIR/nexa-${NEXA_ENVIRONMENT:-unknown}-${timestamp}.dump"

pg_dump \
  --dbname="$DATABASE_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="$backup_path"

printf 'PostgreSQL backup created: %s\n' "$(basename "$backup_path")"

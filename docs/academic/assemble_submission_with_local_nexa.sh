#!/usr/bin/env bash
# Assemble the academic package with the user's real, local Nexa source.
# Usage:
#   bash assemble_submission_with_local_nexa.sh \
#     ~/Downloads/0/Nexa_MVP_VSCode_Local_Setup_Verified/Nexa_MVP_clean
set -Eeuo pipefail

SOURCE_ROOT="${1:-}"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PACKAGE_PARENT="$(dirname -- "$SCRIPT_DIR")"
PACKAGE_NAME="Nexa System"
SOURCE_DEST="$SCRIPT_DIR/Source Code/Nexa_MVP_clean"
ZIP_PATH="$PACKAGE_PARENT/Nexa_System_Academic_Submission_Improved.zip"

if [[ -z "$SOURCE_ROOT" || ! -d "$SOURCE_ROOT" ]]; then
  echo "error=valid_nexa_source_required"
  echo "usage=bash assemble_submission_with_local_nexa.sh ~/Downloads/0/Nexa_MVP_VSCode_Local_Setup_Verified/Nexa_MVP_clean"
  exit 2
fi

if [[ ! -f "$SOURCE_ROOT/package.json" || ! -d "$SOURCE_ROOT/prisma" ]]; then
  echo "error=source_does_not_look_like_nexa_project"
  exit 3
fi

rm -rf "$SOURCE_DEST"
mkdir -p "$SOURCE_DEST"

rsync -a \
  --exclude='.env' \
  --exclude='.env.*' \
  --exclude='*.env' \
  --exclude='node_modules/' \
  --exclude='.next/' \
  --exclude='.git/' \
  --exclude='.nexa-backups/' \
  --exclude='ops/docker/secrets/' \
  --exclude='data/hermes/.env' \
  --exclude='services/hermes-agent/.env' \
  --exclude='*.log' \
  --exclude='logs/' \
  --exclude='coverage/' \
  --exclude='playwright-report/' \
  --exclude='test-results/' \
  --exclude='__pycache__/' \
  --exclude='*.pyc' \
  --exclude='.cache/' \
  --exclude='.DS_Store' \
  --exclude='dist/' \
  "$SOURCE_ROOT/" "$SOURCE_DEST/"

if find "$SOURCE_DEST" -type f \( -name '.env' -o -name '.env.*' -o -name '*.env' \) -print -quit | grep -q .; then
  echo "error=environment_file_detected_after_copy"
  exit 4
fi

if find "$SOURCE_DEST" -type d \( -name node_modules -o -name .next -o -name .git -o -name .nexa-backups \) -print -quit | grep -q .; then
  echo "error=build_or_dependency_directory_detected_after_copy"
  exit 5
fi

if grep -RIlE '^(MANUS_API_KEY|HERMES_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|DATABASE_URL|MIGRATION_DATABASE_URL|POSTGRES_PASSWORD)=[^[:space:]]+' "$SOURCE_DEST" 2>/dev/null | grep -q .; then
  echo "error=potential_secret_assignment_detected_after_copy"
  exit 6
fi

rm -f "$ZIP_PATH"
(
  cd "$PACKAGE_PARENT"
  zip -r -q "$(basename -- "$ZIP_PATH")" "$PACKAGE_NAME" \
    -x '*/.env' '*/.env.*' '/*.env' '*/node_modules/*' '*/.next/*' '*/.git/*' \
       '*/.nexa-backups/*' '*/ops/docker/secrets/*' '*/__pycache__/*' '*/.cache/*' \
       '*/coverage/*' '*/playwright-report/*' '*/test-results/*' '*/logs/*' '*/.DS_Store'
)

unzip -tqq "$ZIP_PATH"
if unzip -Z1 "$ZIP_PATH" | grep -E '(^|/)\.env($|\.)|(^|/)node_modules(/|$)|(^|/)\.next(/|$)|(^|/)\.git(/|$)|(^|/)ops/docker/secrets(/|$)' >/dev/null; then
  echo "error=sensitive_or_build_path_detected_in_zip"
  exit 7
fi

if unzip -Z1 "$ZIP_PATH" | grep -Ei 'blood[ _-]?bank' >/dev/null; then
  echo "error=unwanted_reference_detected_in_zip_paths"
  exit 8
fi

echo "source_copy=ready"
echo "submission_zip=$ZIP_PATH"

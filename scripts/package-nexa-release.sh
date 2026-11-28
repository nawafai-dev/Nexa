#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
output="$(realpath -m "${1:-$root/../Nexa_MVP_Release.zip}")"
staging="$(mktemp -d)"
product_root="$staging/Nexa_MVP_clean"

cleanup() {
  rm -rf "$staging"
}
trap cleanup EXIT

cd "$root"
node scripts/verify-nexa-release-identity.mjs --write-manifest release-manifest.json

if [[ "${RELEASE_SKIP_QUALITY_GATE:-false}" != "true" ]]; then
  npm run verify:stage3
fi

mkdir -p "$product_root"
cp -a "$root/." "$product_root/"
rm -rf \
  "$product_root/.env" \
  "$product_root/.env.local" \
  "$product_root/.next" \
  "$product_root/node_modules" \
  "$product_root/.git" \
  "$product_root/backups"
find "$product_root" -type f \( -name '*.pem' -o -name '*.key' -o -name '*.dump' \) -delete
find "$product_root" -maxdepth 1 -type f -name '.env.*.local' -delete
# Explicitly remove all TypeScript incremental build info files
find "$product_root" -type f -name '*.tsbuildinfo' -delete

if find "$product_root" \( -name '.env' -o -name '.env.local' -o -name 'node_modules' -o -name '.next' -o -name '.git' -o -name '*.pem' -o -name '*.key' -o -name '*.dump' \) -print -quit | grep -q .; then
  echo 'Release packaging failed: secret, dependency, build, or backup path entered staging.' >&2
  exit 1
fi

# Abort if any *.tsbuildinfo files survived removal
if find "$product_root" -name '*.tsbuildinfo' -print -quit | grep -q .; then
  echo 'Release packaging failed: *.tsbuildinfo files found in staging after cleanup.' >&2
  exit 1
fi

rm -f "$output"
(
  cd "$staging"
  zip -rq "$output" Nexa_MVP_clean
)

unzip -Z1 "$output" > "$staging/listing.txt"
for required in \
  'Nexa_MVP_clean/release-manifest.json' \
  'Nexa_MVP_clean/public/brand/nexa-logo-lockup.png' \
  'Nexa_MVP_clean/scripts/verify-nexa-release-identity.mjs' \
  'Nexa_MVP_clean/ops/docker/docker-compose.yml'; do
  grep -Fxq "$required" "$staging/listing.txt"
done

sha256sum "$output"
printf 'Release package created: %s\n' "$output"

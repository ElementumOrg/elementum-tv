#!/usr/bin/env bash
# For release builds: requires the latest released Elementum, in place of the version api:sync wrote for development.
# Fails when that release does not have the app's API yet: release Elementum first, then run the release again.
set -euo pipefail
cd "$(dirname "$0")/.."

file=src/api/min-version.ts
needs=$(sed -n "s/.*MIN_ELEMENTUM = '\(.*\)'.*/\1/p" "$file")
latest=$(git ls-remote --tags --refs "${ELEMENTUM_GIT:-https://github.com/elgatito/elementum}" 'v*' | sed -n 's#.*refs/tags/v\([0-9]*\.[0-9]*\.[0-9]*\)$#\1#p' | sort -V | tail -1)
[[ -n $needs && -n $latest ]] || { echo "Can't tell the versions: needs '$needs', latest release '$latest'" >&2; exit 1; }
if [[ $(printf '%s\n' "$needs" "$latest" | sort -V | tail -1) != "$latest" ]]; then
  echo "The app needs Elementum $needs, but the latest release is $latest: release Elementum first." >&2
  exit 1
fi
printf "// Written by scripts/release-min-version.sh.\nexport const MIN_ELEMENTUM = '%s';\n" "$latest" > "$file"
echo "Requires Elementum $latest"

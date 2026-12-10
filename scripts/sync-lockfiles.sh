#!/usr/bin/env bash
# Keeps the standalone lockfiles of the modules that Cloud Foundry installs at staging
# (app/router, ams) in sync with their package.json. app/router is an npm workspace member,
# so its lockfile must be generated outside the workspace — npm in app/router would act on the root.
# Usage: scripts/sync-lockfiles.sh          update both lockfiles
#        scripts/sync-lockfiles.sh --check  fail if a lockfile is out of date (CI)
set -euo pipefail
cd "$(dirname "$0")/.."

status=0
for module in app/router ams; do
  tmp=$(mktemp -d)
  cp "$module/package.json" "$tmp/"
  [[ -f "$module/package-lock.json" ]] && cp "$module/package-lock.json" "$tmp/"
  (cd "$tmp" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund > /dev/null)
  if cmp -s "$tmp/package-lock.json" "$module/package-lock.json"; then
    echo "$module/package-lock.json is up to date."
  elif [[ "${1:-}" == --check ]]; then
    echo "$module/package-lock.json is out of date — run: bash scripts/sync-lockfiles.sh" >&2
    status=1
  else
    cp "$tmp/package-lock.json" "$module/package-lock.json"
    echo "Updated $module/package-lock.json."
  fi
  rm -rf "$tmp"
done
exit $status

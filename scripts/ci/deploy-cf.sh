#!/usr/bin/env bash
# Run from the checkout matching the verified MTAR; never rebuild in a deploy job.
set -euo pipefail

: "${CF_API:?}" "${CF_USER:?}" "${CF_PASSWORD:?}" "${CF_ORIGIN:?}" "${CF_ORG:?}" "${CF_SPACE:?}" "${MTA_EXT:?}"
archive=mta_archives/archive.mtar
for file in "$archive" "$MTA_EXT"; do
  [[ -s "$file" ]] || { echo "Missing or empty deploy input: $file" >&2; exit 1; }
done

cf api "$CF_API"
# cf auth reads CF_USERNAME and CF_PASSWORD from the environment, not argv.
CF_USERNAME="$CF_USER" cf auth --origin "$CF_ORIGIN"
cf target -o "$CF_ORG" -s "$CF_SPACE"
cf deploy "$archive" -e "$MTA_EXT" -f --retries 3

#!/usr/bin/env bash
# One-time setup for a new GitLab project created from this template — the GitLab
# counterpart of setup-github.sh: creates development/test/production from the current
# default branch, makes development the default branch, protects the three branches
# (no direct push, no force push, merge via MR only) and requires a green pipeline.
# Idempotent. Works on GitLab Free; approval rules and protected environments need Premium.
# Usage: GITLAB_TOKEN=<token with api scope> [GITLAB_URL=https://gitlab.example.com] \
#        scripts/repo/setup-gitlab.sh <group>/<project>
set -euo pipefail

project="${1:?Usage: $0 <group>/<project>}"
: "${GITLAB_TOKEN:?Set GITLAB_TOKEN (Maintainer, scope api)}"
api="${GITLAB_URL:-https://gitlab.com}/api/v4/projects/${project//\//%2F}"

# Token goes via a header file, never argv (visible in the process list).
auth=$(mktemp)
trap 'rm -f "$auth"' EXIT
printf 'PRIVATE-TOKEN: %s\n' "$GITLAB_TOKEN" > "$auth"

call() { curl -sS --fail-with-body -H "@$auth" "$@"; }
status() { curl -sS -o /dev/null -w '%{http_code}' -H "@$auth" "$@"; }

default_branch=$(call "$api" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0)).default_branch)')

for branch in development test production; do
  if [[ "$(status "$api/repository/branches/$branch")" == 200 ]]; then
    echo "Branch $branch exists."
  else
    call -X POST "$api/repository/branches" --data-urlencode "branch=$branch" --data-urlencode "ref=$default_branch" > /dev/null
    echo "Created branch $branch from $default_branch."
  fi
done

call -X PUT "$api" --data default_branch=development \
  --data only_allow_merge_if_pipeline_succeeds=true \
  --data only_allow_merge_if_all_discussions_are_resolved=true > /dev/null
echo "Default branch: development; merges need a green pipeline and resolved threads."

# push 0 = no one (MR only); merge 30 = Developer, 40 = Maintainer.
protect() {
  local branch=$1 merge_level=$2
  [[ "$(status -X DELETE "$api/protected_branches/$branch")" =~ ^(204|404)$ ]] || {
    echo "Could not reset protection of $branch" >&2
    exit 1
  }
  call -X POST "$api/protected_branches" --data "name=$branch" --data push_access_level=0 \
    --data "merge_access_level=$merge_level" --data allow_force_push=false > /dev/null
  echo "Protected $branch (merge: access level $merge_level)."
}
protect development 30
protect test 40
protect production 40

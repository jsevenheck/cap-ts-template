#!/usr/bin/env bash
# One-time setup for a new GitHub repo created from this template:
# creates development/test/production from the current default branch, makes
# development the default branch and applies .github/rulesets/deployment-branches.json.
# Idempotent. Needs `gh` logged in with admin rights on the repo.
# Private repos need GitHub Pro/Team/Enterprise for rulesets to be enforced.
# Usage: scripts/repo/setup-github.sh <owner>/<repo>
set -euo pipefail

repo="${1:?Usage: $0 <owner>/<repo>}"
ruleset_file="$(dirname "$0")/../../.github/rulesets/deployment-branches.json"
ruleset_name=deployment-branches

default_branch=$(gh api "repos/$repo" --jq .default_branch)
base_sha=$(gh api "repos/$repo/git/ref/heads/$default_branch" --jq .object.sha)

for branch in development test production; do
  if gh api "repos/$repo/git/ref/heads/$branch" --silent 2>/dev/null; then
    echo "Branch $branch exists."
  else
    gh api -X POST "repos/$repo/git/refs" -f "ref=refs/heads/$branch" -f "sha=$base_sha" --silent
    echo "Created branch $branch from $default_branch."
  fi
done

gh api -X PATCH "repos/$repo" -f default_branch=development --silent
echo "Default branch: development."

ruleset_id=$(gh api "repos/$repo/rulesets" --jq ".[] | select(.name == \"$ruleset_name\") | .id")
if [[ -n "$ruleset_id" ]]; then
  gh api -X PUT "repos/$repo/rulesets/$ruleset_id" --input "$ruleset_file" --silent
  echo "Updated ruleset $ruleset_name."
else
  gh api -X POST "repos/$repo/rulesets" --input "$ruleset_file" --silent
  echo "Created ruleset $ruleset_name."
fi

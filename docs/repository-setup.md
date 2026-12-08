# Repository Setup (GitHub and GitLab)

Branch protection, default branch and merge rules are **provider settings, not files** — copying this template does not carry them over. Every new project sets them up once, with the script for its provider.

## Branch model

| Branch        | Role                                      | Deploys to (when enabled, see [ci-cd.md](ci-cd.md)) |
| ------------- | ----------------------------------------- | --------------------------------------------------- |
| `development` | default branch, feature MRs/PRs target it | DEV, automatic                                      |
| `test`        | promoted from `development`               | TEST, automatic                                     |
| `production`  | promoted from `test`                      | PROD, manual release                                |

The names are hard-wired in `.github/workflows/ci.yml`, `.gitlab-ci.yml`, the setup scripts and the ruleset. Rename them everywhere together, never in one place.

All three branches: no direct pushes, no force pushes, no deletion, changes only via reviewed PR/MR with a green pipeline.

## GitHub

Ruleset: [`.github/rulesets/deployment-branches.json`](../.github/rulesets/deployment-branches.json) — deletion and force-push blocked, PR with 1 approval (stale approvals dismissed, threads resolved), required status check `verify` (the CI job).

```bash
# Needs gh, logged in with admin rights. Creates the branches from the current
# default branch, sets development as default and applies the ruleset. Idempotent.
bash scripts/repo/setup-github.sh <owner>/<repo>
```

Without the script: **Settings → Rules → Rulesets → New ruleset → Import a ruleset** and pick the JSON file; create the branches and set the default branch under **Settings → General**.

- **Private repos need GitHub Pro, Team or Enterprise** — on GitHub Free, rulesets and branch protection are not enforced for private repositories.
- **Single developer:** 1 required approval blocks you (you cannot approve your own PR). Set `required_approving_review_count` to `0` in the JSON before applying.
- **Organizations** can instead define the same ruleset once at org level (**Organization settings → Rules**) so every new repo is protected automatically.

## GitLab

```bash
# Needs a token with scope `api` and Maintainer role. Creates the branches, sets
# development as default, protects all three branches and requires a green pipeline
# and resolved threads for merges. Idempotent.
GITLAB_TOKEN=<token> bash scripts/repo/setup-gitlab.sh <group>/<project>
# Self-managed: GITLAB_URL=https://gitlab.example.com GITLAB_TOKEN=<token> bash scripts/repo/setup-gitlab.sh <group>/<project>
```

| Branch        | Allowed to push | Allowed to merge         | Force push |
| ------------- | --------------- | ------------------------ | ---------- |
| `development` | No one          | Developers + Maintainers | off        |
| `test`        | No one          | Maintainers              | off        |
| `production`  | No one          | Maintainers              | off        |

Without the script: **Settings → Repository → Protected branches** (values above), **Settings → Repository → Branch defaults** (`development`), **Settings → Merge requests → Merge checks** ("Pipelines must succeed", "All threads must be resolved").

- Works on **GitLab Free**. Required approvals (approval rules), code-owner approval and **protected environments** (who may run the PROD deploy job) need **Premium**. On Free, restrict who has Maintainer role instead.
- **Groups** can set default branch protection for all new projects (**Group → Settings → Repository → Default branch**), but not rules for named branches like `test`/`production` — run the script per project.

## After setup

Continue with [ci-cd.md](ci-cd.md) (CF variables, environments, enabling deployment).

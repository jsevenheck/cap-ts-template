# Dependency Updates

Once a month a bot opens **one PR/MR per ecosystem with all minor and patch updates**. Major updates are ignored — do them deliberately. Nothing is merged automatically: CI must be green and someone merges by hand.

|                       | GitHub                                                                             | GitLab                                                          |
| --------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Tool                  | Dependabot (`.github/dependabot.yml`)                                              | Renovate (`renovate.json` + `renovate` job in `.gitlab-ci.yml`) |
| Covers                | npm (root workspace incl. `app/*`, `ams/`), GitHub Actions SHAs + version comments | npm (root workspace incl. `app/*`, `ams/`)                      |
| `app/router` lockfile | CI check fails → run `bash scripts/sync-lockfiles.sh` and push to the PR           | regenerated automatically (post-upgrade task)                   |
| Setup                 | none — active once the file is on the default branch                               | opt-in, see below                                               |

## GitLab: enable Renovate

1. Create a project access token (role Developer or higher, scope `api`) — or a bot user's token.
2. **Settings → CI/CD → Variables:** `RENOVATE_TOKEN` = the token, masked and protected. Optional: `RENOVATE_GITHUB_COM_TOKEN` (any GitHub read token) so MRs include release notes and github.com lookups aren't rate-limited.
3. **Build → Pipeline schedules:** new schedule on the default branch, monthly (e.g. `0 6 1 * *`).

Scheduled pipelines run only the `renovate` job; lint, test, build and deploy are skipped. Without `RENOVATE_TOKEN` the job does not run at all.

## Why `scripts/sync-lockfiles.sh`

`app/router` and `ams` are installed by the Cloud Foundry buildpack at staging, so they carry their own committed lockfiles ([security.md](security.md#dependencies)). `app/router` is also an npm workspace member: the bots update its `package.json` through the root, not its own lockfile. `scripts/sync-lockfiles.sh --check` runs in both CIs and fails if a lockfile no longer matches its `package.json`; without `--check` it regenerates them.

## Not covered by the bots — check when you do a major update

| What                      | Where                                                                    | How it stays current                                                                          |
| ------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| SAPUI5 version            | `app/items/webapp/index.html` (CDN URL), `manifest.json` `minUI5Version` | pinned on purpose: a new UI5 version needs a test of the app                                  |
| `ws` override             | `package.json`, `app/router/package.json`                                | remove once `@sap/approuter` ships `ws >= 8.22.3` (`npm view @sap/approuter dependencies.ws`) |
| `tar` (accepted advisory) | —                                                                        | update when `@sap/cds` allows `tar` 8 (`npm view @sap/cds peerDependencies.tar`)              |
| Node.js major             | `.nvmrc`, `engines`, CI images                                           | on the next Node LTS                                                                          |

Floating automatically (no action needed): GitLab CI images (`node:24-bookworm`, `debian:bookworm-slim`), MBT (latest 1.x, sha256-checked), CF CLI (latest 8.x from the signed apt repo), MultiApps plugin (latest, checksum-checked by the CF CLI), MCP servers (latest within the major version).

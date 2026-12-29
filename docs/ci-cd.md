# CI and deployment on Cloud Foundry

The MTA build is followed by `scripts/ci/check-build.cjs` on both providers: every TypeScript source and `@impl` handler is in `gen/srv`, and no tests or local configuration are. After a local `npm run build`: `npm run check:build`.

## GitHub Actions CI/CD

[The workflow](../.github/workflows/ci.yml) verifies pull requests and pushes to the repository's default and deployment branches. It uses Node from `.nvmrc`, Java for AMS, and the same npm scripts, MBT install script and `mta.yaml` as GitLab. No CF credentials are needed for verification. The workflow token is read-only. Actions are pinned to commit SHAs; Dependabot updates SHA and version comment monthly ([dependency-updates.md](dependency-updates.md)).

In the Actions run, download **junit** for `reports/junit.xml` (also uploaded for failed tests if written) and **mta** for the successful build's `archive.mtar`. Both expire after seven days. Uploading the JUnit file does not create GitLab-style inline test results.

### Enable GitHub deployment

Deploys are disabled in a fresh fork. PRs run verification only and never select an environment or receive CF credentials.

1. Prepare the CF spaces as described in [deployment.md](deployment.md). Create and protect the `development`, `test` and `production` branches with `scripts/repo/setup-github.sh` — see [repository-setup.md](repository-setup.md).
2. In **Settings → Environments**, create [GitHub Environments](https://docs.github.com/en/actions/concepts/workflows-and-actions/deployment-environments) with exactly the names below. Restrict each to the matching branch. For `production`, also configure required reviewers if your plan supports them and you need an independent approver.
3. In **each environment**, set variables `CF_API`, `CF_ORIGIN`, `CF_ORG` and `CF_SPACE`, and secrets `CF_USER` and `CF_PASSWORD`. Use a least-privileged non-interactive CF account per target. There is no default API endpoint. Unlike GitLab's suffixed org/space variables, GitHub uses the same keys with different environment values.
4. Only when ready, set the **repository Actions variable** `CF_DEPLOY_ENABLED=true` under **Settings → Secrets and variables → Actions → Variables**. Do not put this switch in an environment: the job guard runs before the environment is selected. Unset it to return to CI only. If you mirror the repo, enable deployment on **one** CI provider per target to avoid concurrent cross-provider deploys.

| Protected branch | GitHub environment | Descriptor        | Deployment                                                |
| ---------------- | ------------------ | ----------------- | --------------------------------------------------------- |
| `development`    | `dev`              | `mta-dev.mtaext`  | Automatic after a successful push build                   |
| `test`           | `test`             | `mta-test.mtaext` | Automatic after a successful push build                   |
| `production`     | `production`       | `mta-prod.mtaext` | Manual only; a push verifies and builds but never deploys |

**Release PROD:** wait for the successful `production` push build, then select **Actions → CAP CI → Run workflow → branch: production**. The workflow must exist on the default branch for this button to appear. The deploy job looks up a successful **push** run of this workflow in this repo for that exact production commit. It downloads that run's `mta` artifact; DEV/TEST download the artifact from their current run. All three use the descriptor from the matching checkout. If the run or artifact is missing or expired, deployment fails rather than falling back to another commit or rebuilding. Re-run the production push build to refresh an expired artifact before dispatching.

Deploy jobs to the same target are serialized. GitHub and GitLab share the CF CLI v8/MultiApps installation and deployment commands under `scripts/ci/`; both use normal TLS verification. After deployment, [assign AMS policies and verify the app](deployment.md#post-deployment-assign-ams-policies-to-users).

## GitLab CI/CD

A fresh fork needs **no BTP credentials** to validate a change. Merge request pipelines and pipelines on the default or deployment branches run `lint:all`, Vitest with a GitLab JUnit report, and `mbt build` on Node 24. The npm download cache is keyed by `package-lock.json`; dependencies are installed with `npm ci`. The default branch also reports npm security advisories (non-blocking).

The `test` job runs `npm run test:ci` and declares `reports/junit.xml` as a GitLab JUnit report. The job uploads the report even when tests fail, provided Vitest wrote the file. See [running tests locally](testing.md).

## Enable deployment

1. Prepare the CF spaces, HANA Cloud mapping and IAS entitlements as described in [deployment.md](deployment.md). Use separate spaces for the three targets and check their `.mtaext` files. No Audit Log instance is required by default.
2. Create and protect the `development`, `test` and `production` branches with `scripts/repo/setup-gitlab.sh` — see [repository-setup.md](repository-setup.md). Restrict who can merge into them and who may deploy to the GitLab `production` environment (protected environments where available).
3. Set the following project/group variables in **Settings → CI/CD → Variables**, not in the repository. Protect them; mask credentials and disable variable expansion on passwords. Prefer an environment-scoped technical account for each target, with only the permissions needed in that space. The account and IdP must support non-interactive `cf auth`.

| Variable                       | Purpose                                                                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `CF_API`                       | Required CF API endpoint; set once with scope `*` if shared, or separately for `dev`, `test` and `production`.                    |
| `CF_ORIGIN`                    | Identity provider origin key for the technical user.                                                                              |
| `CF_USER`, `CF_PASSWORD`       | Technical user's login and password. Scope to `dev`, `test` or `production`.                                                      |
| `CF_ORG_DEV`, `CF_SPACE_DEV`   | DEV organization and space.                                                                                                       |
| `CF_ORG_TEST`, `CF_SPACE_TEST` | TEST organization and space.                                                                                                      |
| `CF_ORG_PROD`, `CF_SPACE_PROD` | PROD organization and space.                                                                                                      |
| `CF_DEPLOY_ENABLED`            | Set to `true` **last**, protected, scope `*` so GitLab can evaluate job rules when creating the pipeline. Unset means build only. |

## Branch behavior

| Push to protected branch | GitLab environment | Descriptor        | Deployment                         |
| ------------------------ | ------------------ | ----------------- | ---------------------------------- |
| `development`            | `dev`              | `mta-dev.mtaext`  | Automatic after a successful build |
| `test`                   | `test`             | `mta-test.mtaext` | Automatic after a successful build |
| `production`             | `production`       | `mta-prod.mtaext` | Manual approval (blocking job)     |

MRs, tags and scheduled pipelines never deploy. Each branch pipeline produces its **own** `mta_archives/archive.mtar`; its deploy job downloads that exact artifact, without rebuilding. This is branch-based deployment, not cross-pipeline promotion of one binary. Approve PROD within the artifact retention period (one week), or build again. Concurrent deployments to the same environment are serialized.

Deploy jobs use CF CLI v8, the MultiApps plugin and normal TLS verification. The Linux runner needs outbound access to npm, Debian package repositories, the CF CLI apt repository, GitHub release downloads (MBT, verified against the release checksums; MultiApps plugin, verified by the CF CLI) and the target endpoint. If direct internet access is disallowed, use approved internal runner images with these tools preinstalled.

After the first deploy, [assign AMS policies and verify deployment](deployment.md#post-deployment-assign-ams-policies-to-users). Check `/health` on the backend, then sign in through the approuter as an assigned user and open the Items list. A green health check alone does not verify IAS, AMS or HANA access.

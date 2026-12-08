# Security Decisions

Why the security-relevant configuration looks the way it does. Change these only deliberately, and keep this file in sync.

## Identity (IAS / AMS)

- **IAS redirect URIs are exact** (`mta.yaml`, no `*` prefix, no localhost): the app is single-tenant, and a `*` prefix would also match foreign routes on the shared CF domain. SAP documents wildcards (`*.<host>`) for multitenancy only. Local development runs without IAS (`xs-app-local.json`).
- **`xsuaa-cross-consumption: false`**: there are no XSUAA consumers ([authentication.md](authentication.md) — never add XSUAA).
- **Service-level `@requires` plus entity `@restrict`**: an authenticated user without an AMS policy gets 403. Covered by the test `authenticated user without role → 403`.

## Approuter

- **Sign-out** via `POST /do/logout` with CSRF token (`logoutMethod: POST`, as the approuter docs recommend — a GET logout can be triggered by any foreign page). The landing page button (`launcher.js`, hidden locally) fetches the token, posts, and follows the returned IAS logout URL; IAS redirects to `/logout.html` (the only route without authentication). Session timeout: 15 minutes.
- **Headers**: HSTS, `X-Content-Type-Options`, `Referrer-Policy` and a CSP **without `'unsafe-inline'` in `script-src`**. Keep scripts in files (e.g. `launcher.js`) and add a `localDir` route for each, never inline `<script>`. `style-src` keeps `'unsafe-inline'` because UI5 needs it for some controls.
- `csrfProtection: true` on all backend routes.

## Dependencies

- **`ws` override** in `package.json` and `app/router/package.json`: `@sap/approuter` 23.5.0 pins a vulnerable `ws` (GHSA-37g9-w4hg-h9qr). The router copy matters because CF stages `app/router` standalone. Remove both overrides once an approuter release ships `ws >= 8.22.3`.
- **`tar` advisories (accepted)**: `tar` is an optional peer of `@sap/cds` (`^7.5.6`); fixes exist only in `tar` 8. It is installed in the deployed backend (`npm ci` installs optional peers) but only used for MTX extensibility, which this template does not use. Do not force `tar` 8; update when `@sap/cds` allows it.
- **Lockfiles for every deployed module:** `gen/srv` and `gen/db` get theirs from `cds build`; `app/router/package-lock.json` and `ams/package-lock.json` are committed because those modules are installed by the CF buildpack at staging. After changing `app/router/package.json`, regenerate its lockfile outside the workspace (copy `package.json` to an empty folder, `npm install --package-lock-only`, copy the lockfile back); for `ams/`: `npm install --package-lock-only --prefix ams`.
- **Never downgrade** to silence an advisory; no `npm audit fix --force`.

## Supply chain

Pinned on purpose — update version and checksum/digest together:

| What                           | Where                                                              |
| ------------------------------ | ------------------------------------------------------------------ |
| GitHub Actions (commit SHA)    | `.github/workflows/ci.yml`                                         |
| GitLab CI images (digest)      | `.gitlab-ci.yml`                                                   |
| MBT binary + sha256            | `scripts/ci/install-mbt.sh` (both CI files call it)                |
| CF CLI (`cf8-cli` apt version) | `scripts/ci/install-cf.sh`                                         |
| CF MultiApps plugin + sha256   | `scripts/ci/install-cf.sh`                                         |
| MCP servers                    | `.mcp.json`, `.pi/mcp.json` ([agent-tooling.md](agent-tooling.md)) |

## Repository

Branch protection for `development`, `test` and `production` on GitHub **and** GitLab: [repository-setup.md](repository-setup.md). Agents may commit and push (see [agent-tooling.md](agent-tooling.md#agent-permissions)), so protected branches are what keeps unreviewed code out of the deployment branches.

## Data privacy

**Audit Log in production is off** because the template stores no personal data. As soon as it does, annotate `@PersonalData` and enable [Optional BTP Audit Log](deployment.md#optional-btp-audit-log).

## Local development

`pg.yml` binds PostgreSQL to `127.0.0.1` only — its default password must never be reachable from the network.

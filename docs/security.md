# Security Decisions

Why the security-relevant configuration looks the way it does. Change these only deliberately, and keep this file in sync.

## Identity (IAS / AMS)

- **IAS redirect URIs are exact** (`mta.yaml`, no `*` prefix, no localhost): the app is single-tenant, and a `*` prefix would also match foreign routes on the shared CF domain. SAP documents wildcards (`*.<host>`) for multitenancy only. Local development runs without IAS (`xs-app-local.json`).
- **`xsuaa-cross-consumption: false`**: there are no XSUAA consumers ([authentication.md](authentication.md) — never add XSUAA).
- **`CoreService` only requires `authenticated-user`**: it returns the caller's own roles, nothing else.
- **Service-level `@requires` plus entity `@restrict`**: an authenticated user without an AMS policy gets 403. Covered by the test `authenticated user without role → 403`.

## Approuter

- **Sign-out** via `POST /do/logout` with CSRF token (`logoutMethod: POST`, as the approuter docs recommend — a GET logout can be triggered by any foreign page). The landing page button (`launcher.js`, hidden locally) fetches the token, posts, and follows the returned IAS logout URL; IAS redirects to `/logout.html` (the only route without authentication). Session timeout: 15 minutes.
- **Explicit backend routes only**: `xs-app.json` has no catch-all to the backend, so a new service is not reachable through the approuter until it gets its own route. CAP authorization still applies to every request. `xs-app-local.json` keeps the catch-all.
- **Headers**: HSTS, `X-Content-Type-Options`, `Referrer-Policy` and a CSP **without `'unsafe-inline'` in `script-src`**. Keep scripts in files (e.g. `launcher.js`) and add a `localDir` route for each, never inline `<script>`. `style-src` keeps `'unsafe-inline'` because UI5 needs it for some controls. `worker-src` allows `blob:` for the web workers of UI5 charts; `cds watch` sends no CSP, so CSP problems only show up behind the approuter.
- `csrfProtection: true` on all backend routes.
- **Session cookie** is `__Host-JSESSIONID` (approuter 24 default; OAuth state cookies get the same prefix). The approuter enforces HTTPS: plain HTTP gets 403 unless the request carries `X-Forwarded-Proto: https`, and `SECURE_SESSION_COOKIE=false` does not change that. Only `start.js --local` opts out with `SESSION_COOKIE_HOST_PREFIX=false` — never set it in `mta.yaml` or `mta-*.mtaext`. Scripts and tests that read the cookie need the new name, and an HTTP health check on the approuter must send the header.

## Dependencies

- **Lockfiles for every deployed module:** `gen/srv` and `gen/db` get theirs from `cds build`; `app/router/package-lock.json` and `ams/package-lock.json` are committed because those modules are installed by the CF buildpack at staging. After changing `app/router/package.json` or `ams/package.json`, run `bash scripts/sync-lockfiles.sh`; CI fails with `--check` if you forget.
- **Never downgrade** to silence an advisory; no `npm audit fix --force`.

## Supply chain

Versions float where integrity is still verified, and are pinned where an update needs a review:

| What                      | Where                         | How                                                                     |
| ------------------------- | ----------------------------- | ----------------------------------------------------------------------- |
| npm packages              | `package.json` + lockfiles    | `^` ranges, exact versions in the lockfiles; monthly bot PRs            |
| GitHub Actions            | `.github/workflows/ci.yml`    | commit SHA (GitHub's recommendation); Dependabot updates them           |
| GitLab CI images          | `.gitlab-ci.yml`              | floating tags (`node:24-bookworm`) — OS security patches on every run   |
| MBT                       | `scripts/ci/install-mbt.sh`   | latest 1.x, sha256-checked against the release's `checksums.txt`        |
| CF CLI + MultiApps plugin | `scripts/ci/install-cf.sh`    | latest 8.x from the signed apt repo; plugin checksum-checked by the CLI |
| MCP servers               | `.mcp.json`, `.pi/mcp.json`   | latest within the major version                                         |
| SAPUI5                    | `app/items/webapp/index.html` | pinned version — a UI5 update needs an app test                         |

Bot setup and what the bots don't cover: [dependency-updates.md](dependency-updates.md).

## Repository

Branch protection for `development`, `test` and `production` on GitHub **and** GitLab: [repository-setup.md](repository-setup.md). Agents may commit and push (see [agent-tooling.md](agent-tooling.md#agent-permissions)), so protected branches are what keeps unreviewed code out of the deployment branches.

## Data privacy

**Audit Log in production is off** because the template stores no personal data. As soon as it does, annotate `@PersonalData` and enable [Optional BTP Audit Log](deployment.md#optional-btp-audit-log).

## Local development

`pg.yml` binds PostgreSQL to `127.0.0.1` only — its default password must never be reachable from the network.

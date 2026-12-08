# cap-template

Template SAP CAP project — Fiori Elements + IAS/AMS (no XSUAA) on SAP BTP Cloud Foundry with SAP HANA Cloud (PostgreSQL as a prepared alternative — see [docs/postgresql.md](docs/postgresql.md)).

Use this repo as the starting point for a new CAP app. Replace the sample `items` entity, the `TemplateService` name, and the `cap-template-*` MTA/IAS service names with your own.

## Prerequisites

- Node.js v24 (see `.nvmrc`)
- `@sap/cds-dk` globally: `npm install -g @sap/cds-dk`
- For deploy: `cf` CLI + `mbt`

## Local Development

```bash
npm ci
cds watch
```

- CAP + Fiori at http://localhost:4004
- Fiori app at http://localhost:4004/items/index.html
- Landing page at http://localhost:4004/ (served by CAP in dev)

> **Note for Windows devs:** Vitest's bundler uses native bindings under `@rolldown/binding-*`. There's a [known npm bug](https://github.com/npm/cli/issues/4828) that sometimes fails to install the Windows binding automatically, causing `Cannot find native binding` errors. If you hit this, run `npm install @rolldown/binding-win32-x64-msvc --no-save` (the `--no-save` flag is important — do **not** pin it to `package.json`, that would break `npm ci` on the Linux CI runner).

Auth is mocked locally — two users defined in `.cdsrc.json`:

| User           | Roles          |
| -------------- | -------------- |
| `admin`        | `Admin`        |
| `templateUser` | `TemplateUser` |

### Approuter (full flow incl. landing page)

```bash
npm run start:router
```

Runs the approuter at http://localhost:5000 with `authenticationMethod: none` (xs-app-local.json).

## Testing & Linting

```bash
npm test              # integration tests via Vitest + @cap-js/cds-test
npm run test:ci       # same tests plus a JUnit report at reports/junit.xml
npm run lint          # ESLint on srv/ plus CDS models in db/ and app/
npm run lint:ui5      # ui5lint on app/items/
npm run typecheck     # TypeScript type-check (srv/ + test/)
npm run lint:all      # ESLint + UI5 linter + typecheck + Prettier
npm run audit         # npm audit --audit-level=high
```

## Agent tooling (RTK + Trail)

Optional helper scripts install the RTK (Rust Token Killer) and Trail CLIs for the current user and offer global integrations with Claude Code and Pi. They skip installed tools and ask before changing agent configuration. They do **not** run project-local `trail init` or `trail build`.

```powershell
# Windows PowerShell — from this repository
.\scripts\setup-agent-tools.ps1
```

```bash
# macOS — from this repository
bash scripts/setup-agent-tools.sh
```

On Windows, RTK is fetched from the official `rtk-ai/rtk` GitHub release into `~/.local/bin`; that directory is added to the current user's PATH without replacing existing entries. On macOS, the script uses Homebrew if available, otherwise RTK's official installer. Trail is installed with `npm install --global @trailhq/trail-code` (formerly `@nanonets/graft`) if missing. Both scripts verify RTK with `rtk gain` before offering integrations; they do not replace an existing RTK command that fails verification.

The setup offers the official RTK Claude hook and Pi extension, the third-party [`pi-graft`](https://pi.dev/packages/pi-graft) Pi package, and (if Claude Code is installed) a **user-scoped** Trail MCP server. Review the prompts before accepting: global integration modifies files under your home directory / user settings. `pi-graft` is third-party extension code; review its source before installing if needed.

Trail's richer hooks and agent instructions are project-local. In a repository, preview before applying them:

```bash
trail init --dry-run
trail init --agents claude --dry-run  # select Claude Code explicitly
```

To generate this repo's local graph, run `trail build` from its root. The `pi-graft` package documents `trail init --agents agents` for adding Trail instructions to a project's `AGENTS.md`; this is intentionally not run by the global setup script.

## TypeScript scope

The CAP backend under `srv/` and the integration tests under `test/` use TypeScript 6.0.3. The Fiori/UI5 app under `app/items/` intentionally remains JavaScript because it has a separate UI5 TypeScript/transpilation toolchain; the approuter also remains JavaScript.

## Deployment

See [CI/CD setup](docs/ci-cd.md) for GitHub Actions and GitLab. Both verify changes without BTP credentials. With deployment enabled, DEV/TEST deploy automatically from protected branches; PROD requires a manual release. For manual deployment and optional BTP Audit Log, see [the deployment guide](docs/deployment.md).

```bash
npm ci
mbt build
cf deploy mta_archives/cap-template_1.0.0.mtar -e mta-dev.mtaext   # DEV
cf deploy mta_archives/cap-template_1.0.0.mtar -e mta-test.mtaext  # TEST
cf deploy mta_archives/cap-template_1.0.0.mtar -e mta-prod.mtaext  # prod
```

Before deploying, make sure a SAP HANA Cloud instance is available to the target space — the MTA creates only the HDI container, so the `mta-*.mtaext` files need no service names (only `database_id` if several HANA instances are visible). Using PostgreSQL instead: [docs/postgresql.md](docs/postgresql.md).

## Renaming the template

When using this as a starting point, rename in this order:

1. `package.json` — `name`
2. `mta.yaml`, `mta-*.mtaext` — `cap-template-*` module names and `cap-template-ias`
3. `srv/TemplateService.cds`, `srv/handler/TemplateService.ts`, `srv/code/TemplateService.ts`, `srv/annotations/TemplateServiceAuth.cds` + service name `TemplateService`
4. `ams/dcl/cap/basePolicies.dcl` — `TemplateUser` policy if needed
5. `.cdsrc.json` — mocked user roles + policies
6. `app/items/*` — rename folder + Fiori app namespace (`items` → your namespace) in `manifest.json`, `index.html`, `Component.js`, controller extension files
7. `app/router/index.html` — title, tiles, dev role buttons
8. `app/router/xs-app.json`, `xs-app-local.json` — route patterns
9. `db/schema.cds` + `test/data/*.csv` (sample data, dev only) / `db/data/*.csv` (real initial data, also deployed) — your real entities

Search for `template` / `Template` / `items` / `Items` across the repo to find anything missed.

## Authentication & Authorization

- **IAS** handles login via OAuth2/OIDC + X.509 mTLS between services
- **AMS** handles role-based authorization via DCL policies in `ams/dcl/cap/`
- No XSUAA — do not add `xs-security.json`

| Action | TemplateUser | Admin |
| ------ | ------------ | ----- |
| Read   | ✅           | ✅    |
| Create | ✅           | ✅    |
| Update | ✅           | ✅    |
| Delete | ❌           | ✅    |

UI buttons (Create/Delete) are shown/hidden dynamically via the `UIPermissions` singleton.

## Stack

| Layer    | Tech                                     |
| -------- | ---------------------------------------- |
| Backend  | `@sap/cds` v10, Node.js v24, Express v5  |
| Database | SAP HANA Cloud (prod), SQLite (dev)      |
| Frontend | SAP Fiori Elements via `cds-plugin-ui5`  |
| Gateway  | `@sap/approuter`                         |
| Auth     | SAP IAS + AMS                            |
| Audit    | Console (dev/test); BTP Audit Log opt-in |

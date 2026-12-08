# AGENTS.md — cap-template

## Project Overview

Template SAP CAP project with SAP HANA Cloud on SAP BTP (PostgreSQL as a prepared, commented-out alternative). Use this repo as a starting point — replace the `items` sample entity and `cap-template-*` service names with your own.

- **Backend:** `@sap/cds` v10, Node.js >=24 (`.nvmrc` pinned; `@sap/cds` v10 itself only requires >=22, but CAP only supports the two current Active/Maintenance LTS lines — Node 24 is Active LTS as of mid-2026), Express v5
- **Language:** TypeScript 6.0.3 for `srv/` and `test/` (via `cds-typer` + `cds-tsx`); the UI5 app under `app/items/`, the approuter under `app/router/`, and tooling scripts intentionally stay plain `.js`/CJS
- **Database:** SQLite (dev, file `db.sqlite`) / SAP HANA Cloud HDI container (production, `@cap-js/hana`) — PostgreSQL optional, switch via [postgresql.md](docs/postgresql.md)
- **Frontend:** SAP Fiori Elements List Report + Object Page, served via `cds-plugin-ui5`
- **Gateway:** SAP Approuter (`app/router/`)
- **Auth:** SAP IAS (Identity Authentication Service) + AMS — **NO XSUAA, no xs-security.json**
- **Audit Logging:** `@cap-js/audit-logging` — console in dev/test; BTP Audit Log is opt-in in production (see `docs/deployment.md`)
- **Deployment:** MTA on SAP BTP Cloud Foundry

## Reading `docs/` — on demand, not upfront

Full guides live in [docs/README.md](docs/README.md) (architecture, auth, development, testing, Fiori Elements, adding a new app, PostgreSQL alternative + mapping, destinations, deployment, CI/CD, repository setup, security, pitfalls, agent tooling, versioning, renaming). Every `docs/*.md` link in this file is a **pointer to open only when a task actually touches that area**, not a reading list. Don't pre-read the whole folder, or a whole file, "just in case" — jump straight to the section a link points at.

---

## Trail

Use **Trail** (`@trailhq/trail-code`, formerly Graft) by default for active source-code work:

- code navigation, symbol lookup, callers/callees, dependencies, and impact analysis
- refactoring and current working-tree context
- locating code and tracing code paths

CLI: `trail ask "<task>" --source`, `trail grep "<literal>"`, `trail skeleton <file>`, `trail callers <sym>`, `trail map`.

Available MCP tools (`trail mcp`):

- `trail_repo_map`
- `trail_find_code`
- `trail_file_api`
- `trail_trace_calls`
- `trail_find_all`
- `trail_check_freshness`

Trail refreshes structural queries automatically when possible. Use `trail build` if the local graph is missing and `trail build --check` to detect drift. `.trail/cache/` is a regenerable local cache and must not be committed; `.trail/learnings/` is team memory and **is** committed (`trail note` to add, `trail check` before committing).

---

## Architecture

Runtime diagram, full file tree, and the `srv/` layering rules (adesso BTP Development Guidelines Level 2 — why auth annotations, Fiori annotations, and handler wiring each live in a separate file) live in [architecture.md](docs/architecture.md). Read it before restructuring anything under `srv/`.

---

## Development Workflow

```bash
cds watch          # starts everything: CAP + Fiori apps at http://localhost:4004
```

- Fiori app: `http://localhost:4004/items/index.html`
- `cds watch` uses `db.sqlite` (file-based) and seeds from `test/data/items.csv` (sample data — dev/test only, never in the production build)
- **Do NOT run `ui5 serve`** — `cds-plugin-ui5` handles UI5 serving via `cds watch`
- Approuter smoke-testing (`start:router`), SQLite reseeding (`deploy:sqlite`), the optional local-PostgreSQL profile (`db:pg:up` / `start:pg` / `deploy:pg`, SAP's documented `[pg]` profile), the Prettier/ESLint split, and the TypeScript setup (why `typescript` is pinned to `6.0.3`, why `module`/`moduleResolution` is `node16`, the `tsconfig.json` vs `tsconfig.test.json` split) are covered in [development.md](docs/development.md)

### Testing & Linting

```bash
npm test              # integration tests via Vitest + @cap-js/cds-test (config: vitest.config.js)
npm run lint          # ESLint on srv/ + CDS model lint in db/ and app/ (zero warnings)
npm run lint:ui5      # ui5lint on app/items/ via @ui5/linter
npm run typecheck     # tsc --noEmit -p tsconfig.test.json (srv/ + test/)
npm run lint:all      # eslint + ui5lint + typecheck + prettier --check
npm run format        # prettier --write on all formatted source files
npm run format:check  # prettier --check (used by CI; gates MRs)
npm run audit         # npm audit --audit-level=high
```

Tests spin up the full CAP server in-process against SQLite. Single shared `cds.test()` instance per run to avoid AMS DCN recompilation conflicts on Windows. GitLab CI runs lint, tests and an MTA build on MRs and the default/deployment branches. GitHub Actions also verifies PRs and default/deployment branches. On both providers CF deployments are opt-in (DEV/TEST automatic, PROD manual) (see `docs/ci-cd.md`). Jest→Vitest migration rationale and the `[test]`-profile-without-AMS decision: [testing.md](docs/testing.md).

---

## Authentication & Authorization

- Mocked local dev users need **both** `roles` (for `@requires`) and `policies` (for AMS injection); production is IAS+AMS, **never XSUAA**.
- **Key constraint:** `req.user.roles` is empty with IAS+AMS in production — always use `req.user.is('RoleName')`.
- Auth lives in `srv/annotations/TemplateServiceAuth.cds` (the `@requires`/`@restrict` two-file pattern), never in `srv/TemplateService.cds` itself.
- `UIPermissions` singleton drives Fiori Elements Create/Edit/Delete button visibility at runtime.
- AMS deployer runs before the backend (`deployed-after` in `mta.yaml` is load-bearing); `ams/dcl/schema.dcl` stays at the root of `ams/dcl/`, not inside `cap/`.

Full mocked-user config, the two-file auth pattern, handler registration, and the `UIPermissions` annotation: [authentication.md](docs/authentication.md).

---

## Database: SAP HANA Cloud (default) / PostgreSQL (optional)

- `[production]` and `[hybrid]` use `kind: hana` (`.cdsrc.json`); `cds build --production` emits HDI artifacts to `gen/db`, deployed by `cap-template-db-deployer` into the MTA-created HDI container `cap-template-db` (`hdi-shared`).
- `db/undeploy.json` must **never** list `*.hdbtable` (data loss).
- PostgreSQL: all blocks are still in `mta.yaml` / `mta-*.mtaext` (commented out), `@cap-js/postgres` stays a devDependency for the local `[pg]` profile. Full switch checklist: [postgresql.md](docs/postgresql.md).
- `@cds.persistence.exists` (pre-existing tables) is a PostgreSQL concern; table-name derivation and type mapping: [postgres-mapping.md](docs/postgres-mapping.md).

---

## Fiori Elements

Draft (`@odata.draft.enabled`) is required for the Create button to render at all; OData Capabilities need CDS dot notation, not struct syntax; FPM header actions have strict file-extension/namespace requirements. Full details, including manifest.json and xs-app.json config: [fiori-elements.md](docs/fiori-elements.md).

---

## Deployment (MTA)

```bash
npm ci        # always run before mbt build — MBT can leave node_modules inconsistent
mbt build
cf deploy mta_archives/cap-template_1.0.0.mtar -e mta-dev.mtaext    # DEV
cf deploy mta_archives/cap-template_1.0.0.mtar -e mta-test.mtaext   # TEST
cf deploy mta_archives/cap-template_1.0.0.mtar -e mta-prod.mtaext   # production
```

`cap-template-srv` declares `health-check-type: http` + `health-check-http-endpoint: /health` in `mta.yaml`. CAP serves `GET /health` out of the box since `@sap/cds` v7.8 — no custom handler needed.

Before deploying, make sure a SAP HANA Cloud instance is available to the target space (in-space or instance mapping) — the MTA creates only the HDI container. Set `database_id` in `mta-*.mtaext` only if several HANA instances are visible. After deploy: **manually assign AMS policies** (`cap.Admin`, `cap.TemplateUser`) to users in the IAS cockpit — without this all users get HTTP 403.

Full deploy walkthrough (prerequisites, HANA Cloud instance, pre-deploy checklist, hybrid testing, rollback, Audit Log): [deployment.md](docs/deployment.md). IAS X.509 certificate rotation: [authentication.md](docs/authentication.md); why the HTML5 Application Repository is not used: [architecture.md](docs/architecture.md).

---

## Renaming the Template

When using this as a starting point for a new project, string-replace `cap-template`, `TemplateService`, `TemplateUser`/`templateUser`, `Items`/`items`, and the OData service path across the repo, in a specific order to avoid missed spots. Full step-by-step list: [renaming-template.md](docs/renaming-template.md).

---

## Common Pitfalls

Before changing auth, approuter config, Fiori Elements, TypeScript setup, seed data or handlers, skim [pitfalls.md](docs/pitfalls.md) — a one-line-per-landmine index with links to the full explanation.

---

## Repository Setup & Security

Branch model (`development` default → `test` → `production`), branch protection for **GitHub and GitLab**, and the security decisions behind the IAS/approuter/dependency config: [repository-setup.md](docs/repository-setup.md), [security.md](docs/security.md). Anything you add for GitHub CI or repo setup needs its GitLab counterpart, and vice versa.

---

## MCP Tools Available

```
mcp__cap__search_docs            — search CAP documentation
mcp__cap__search_model           — inspect the CDS model in this project
mcp__ui5__get_api_reference      — UI5 control API reference
mcp__ui5__run_manifest_validation — validate manifest.json
mcp__ui5__run_ui5_linter         — lint UI5 code
```

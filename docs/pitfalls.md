# Pitfalls

Things that cost us time on this stack — one line each, details in the linked guide.

## Auth

- XSUAA must not be added (no `xs-security.json`) — IAS + AMS only. [authentication.md](authentication.md)
- `req.user.roles` is empty with IAS + AMS in production — use `req.user.is('Role')`. [authentication.md](authentication.md)
- `@sap/ams` as devDependency only → `@sap/xssec` silently disables AMS → 403 for everyone. [authentication.md](authentication.md)
- AMS deployer path is `ams/` (not `gen/policies`); `schema.dcl` must be at the root of `ams/dcl/`. [authentication.md](authentication.md)
- No policies assigned in IAS after the first deploy → 403 for everyone. [deployment.md](deployment.md#post-deployment-assign-ams-policies-to-users)

## Fiori Elements

- Without `@odata.draft.enabled` the Create button is never rendered (`UI.CreateHidden` can only hide it). [fiori-elements.md](fiori-elements.md)
- `@Capabilities: {...}` struct syntax generates no OData annotations — use dot notation. [fiori-elements.md](fiori-elements.md)
- List Report needs both `initialLoad: "Enabled"` and `navigation` in `manifest.json`. [fiori-elements.md](fiori-elements.md)
- FPM header action handlers are plain `.js` (not `.controller.js`) and must not also be registered as `controllerExtensions`; FE lifecycle hooks go inside `override: {}`; module names use the resource root `items.*`. [fiori-elements.md](fiori-elements.md)
- Draft activation: validate in `before('CREATE'/'UPDATE', Items)` — `draftActivate` did not work as a named event for us.

## Approuter

- `localDir` routes need `"target": "$1"`, otherwise the full path is appended (double path → 404). [fiori-elements.md](fiori-elements.md#approuter-routes)
- No inline `<script>` — the CSP blocks it; add a file and a `localDir` route. [security.md](security.md#approuter)
- 403 on every plain-HTTP request → approuter 24 enforces HTTPS; locally use `npm run start:router`, which opts out. [development.md](development.md#approuter-full-flow)

## Data

- `test/data/` is dev/test only; `db/data/` is deployed and overwritten on every HANA deploy. [deployment.md](deployment.md#initial-data-vs-test-data)
- CSV file names must match the entity name (`<namespace>-<entity>.csv`, no namespace → `items.csv`). [adding-a-new-app.md](adding-a-new-app.md#seed-data-local-dev)
- `@cds.persistence.name` does not exist — rename the entity to match an existing table. [postgres-mapping.md](postgres-mapping.md)
- Never list `*.hdbtable` in `db/undeploy.json` — drops tables with data. [deployment.md](deployment.md#2-dbundeployjson-never-lists-tables)
- Draft data gone after a schema change → `npm run deploy:sqlite`.

## Handlers

- Awaiting external calls in `on`/`after` runs them inside the DB transaction — use `req.on('succeeded')`. [architecture.md](architecture.md#side-effects-in-handlers)

## Tooling

- After `mbt build`, run `npm ci` — MBT removes devDependencies from `node_modules`.
- `cds watch` can crash on Windows (libuv assertion); restart it. [development.md](development.md#windows)
- Don't move `typescript` to 7 or change `module`/`moduleResolution`; keep `@impl` paths extension-less; keep `test/vitest.setup.ts`. [development.md](development.md#typescript)
- `npm start` does not work locally (TypeScript) — use `cds watch`. [development.md](development.md)

## CI / repository

- CI and repo setup exist for GitHub **and** GitLab — change both. Branch names `development`/`test`/`production` are hard-wired. [repository-setup.md](repository-setup.md)
- Changed `app/router/package.json` or `ams/package.json`? Run `bash scripts/sync-lockfiles.sh`. [dependency-updates.md](dependency-updates.md)
- Never downgrade dependencies or run `npm audit fix --force`. [security.md](security.md#dependencies)

# Pitfalls

Things that cost us time on this stack — one line each, details in the linked guide.

## Auth

- XSUAA must not be added (no `xs-security.json`) — IAS + AMS only. [authentication.md](authentication.md)
- `req.user.roles` is empty with IAS + AMS in production — use `req.user.is('Role')`. [authentication.md](authentication.md)
- `@sap/ams` as devDependency only → `@sap/xssec` silently disables AMS → 403 for everyone. [authentication.md](authentication.md)
- AMS deployer path is `ams/` (not `gen/policies`); `schema.dcl` must be at the root of `ams/dcl/`. [authentication.md](authentication.md)
- No policies assigned in IAS after the first deploy → 403 for everyone. [deployment.md](deployment.md#post-deployment-assign-ams-policies-to-users)

- `@restrict` is only checked on the target entity of a request, not on `$expand`ed or inlined ones. Hide such navigations in the projection (`excluding`). [CAP: limitations](https://cap.cloud.sap/docs/guides/security/authorization)

## Fiori Elements

- Without `@odata.draft.enabled` the Create button is never rendered (`UI.CreateHidden` can only hide it). [fiori-elements.md](fiori-elements.md)
- `@Capabilities: {...}` struct syntax generates no OData annotations — use dot notation. [fiori-elements.md](fiori-elements.md)
- List Report needs both `initialLoad: "Enabled"` and `navigation` in `manifest.json`. [fiori-elements.md](fiori-elements.md)
- FPM header action handlers are plain `.js` (not `.controller.js`) and must not also be registered as `controllerExtensions`; FE lifecycle hooks go inside `override: {}`; module names use the resource root `items.*`. [fiori-elements.md](fiori-elements.md)
- Draft activation: validate in `before('CREATE'/'UPDATE', Items)` — `draftActivate` did not work as a named event for us.

- Dropdowns, virtual fields, default sort, chart colours and more: [fiori-elements.md](fiori-elements.md#patterns-and-traps)

## Approuter

- `localDir` routes need `"target": "$1"`, otherwise the full path is appended (double path → 404). [fiori-elements.md](fiori-elements.md#approuter-routes)
- No inline `<script>` — the CSP blocks it; add a file and a `localDir` route. [security.md](security.md#approuter)
- 403 on every plain-HTTP request → approuter 24 enforces HTTPS; locally use `npm run start:router`, which opts out. [development.md](development.md#approuter-full-flow)

- New service → 404 behind the approuter until it has its own route in `xs-app.json`.
- Charts empty when deployed but fine locally → CSP. `cds watch` sends none. [security.md](security.md#approuter)

## Data

- `test/data/` is dev/test only; `db/data/` is deployed and overwritten on every HANA deploy. [deployment.md](deployment.md#initial-data-vs-test-data)
- CSV file names must match the entity name (`<namespace>-<entity>.csv`, no namespace → `items.csv`). [adding-a-new-app.md](adding-a-new-app.md#seed-data-local-dev)
- `@cds.persistence.name` does not exist — rename the entity to match an existing table. [postgres-mapping.md](postgres-mapping.md)
- Never list `*.hdbtable` in `db/undeploy.json` — drops tables with data. [deployment.md](deployment.md#2-dbundeployjson-never-lists-tables)
- Draft data gone after a schema change → `npm run deploy:sqlite`.

- HANA treats NULLs as equal in composite `@assert.unique`, SQLite does not. For "exactly one of these columns is set", use one constraint over all of them.
- A row without `modifiedAt` has no ETag and cannot be edited or deleted in the app (428). Give every CSV a `modifiedAt` column and fill it when you add `managed` to existing data.
- HDI rejects CSV files with unquoted commas or a wrong number of fields; SQLite accepts them.
- `in` lists that grow with the data must be batched, SQLite limits the number of parameters.
- An unmanaged association can follow a managed one only to the keys of its target; expose other values as a column in the projection.
- `@readonly` on a managed association does not stop its foreign key from arriving at draft activation; delete it in the handler.

## Handlers

- Awaiting external calls in `on`/`after` runs them inside the DB transaction — use `req.on('succeeded')`. [architecture.md](architecture.md#side-effects-in-handlers)

- `UPSERT` raises its own event: `CREATE` and `UPDATE` handlers do not run.
- `srv.schedule(event, data)` uses the event as task name, and tasks with the same name replace each other. Name per-record tasks with `.as(name)`.
- A programming error (e.g. `TypeError`) in a queued handler stops the process.

## Tooling

- After `mbt build`, run `npm ci` — MBT removes devDependencies from `node_modules`.
- Tests report "no tests" on Windows → lower-case drive letter. [testing.md](testing.md#traps)
- `cds watch` can crash on Windows (libuv assertion); restart it. [development.md](development.md#windows)
- Don't move `typescript` to 7 or change `module`/`moduleResolution`; keep `@impl` paths extension-less; keep `test/vitest.setup.ts`. [development.md](development.md#typescript)
- `npm start` does not work locally (TypeScript) — use `cds watch`. [development.md](development.md)

## CI / repository

- CI and repo setup exist for GitHub **and** GitLab — change both. Branch names `development`/`test`/`production` are hard-wired. [repository-setup.md](repository-setup.md)
- Changed `app/router/package.json` or `ams/package.json`? Run `bash scripts/sync-lockfiles.sh`. [dependency-updates.md](dependency-updates.md)
- Never downgrade dependencies or run `npm audit fix --force`. [security.md](security.md#dependencies)

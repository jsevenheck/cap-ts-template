# Architecture

## Runtime

```
Browser → [Approuter app/router/] → [CAP srv/ :4004] → [SAP HANA Cloud (HDI container)]
                 IAS OAuth2                 IAS X.509 mTLS

MTA deploy-time tasks (no-start):
  cap-template-ams-policies-deployer → IAS (DCL policies)   [path: ams/]
  cap-template-db-deployer           → HDI container (gen/db)   [PostgreSQL alternative: docs/postgresql.md]
```

## File Structure

```
_i18n/                       # CAP model labels and validation messages (English fallback + German)
db/
  schema.cds                  # Entity: "items" (no namespace → table "items" / HANA "ITEMS")
  undeploy.json               # HDI undeploy allow-list (never list .hdbtable)
srv/
  TemplateService.cds         # Service definition + UIPermissions singleton — no auth here
  annotation.cds               # Annotations registry — imports everything under annotations/
  annotations/
    TemplateServiceAuth.cds    # Auth annotations (@requires, @restrict) — separate file
  handler/
    TemplateService.ts         # cds.ApplicationService subclass — registers all handlers in init()
  code/
    TemplateService.ts         # validateItems, readUIPermissions, readUserContext (business logic)
app/
  items/
    annotations.cds           # ALL Fiori UI annotations — never in srv/
    webapp/
      manifest.json           # Routing, model config, initialLoad, navigation
      Component.js            # extends sap/fe/core/AppComponent
      index.html              # UI5 bootstrap (CDN: sapui5.hana.ondemand.com/1.148.8)
      ext/controller/         # FPM action handlers (plain UI5 .js, NOT .controller.js)
    ui5.yaml                  # specVersion 4.0 with server.customMiddleware
    package.json              # Required for npm workspace (name: "items")
  router/
    index.html                # Custom landing page (Vanilla HTML, role-based tile visibility)
    xs-app.json                # Production routing (IAS auth, welcomeFile: /index.html)
    xs-app-local.json          # Local routing (no auth, welcomeFile: /index.html)
    start.js                   # Toggles between configs via --local flag
ams/
  dcl/
    schema.dcl                # AMS schema (must be at root of dcl/, NOT inside cap/)
    cap/
      basePolicies.dcl        # Role definitions: Admin, TemplateUser
docs/                          # Task-specific guides — see docs/README.md
test/
  template.test.ts            # Integration tests (Vitest + @cap-js/cds-test)
vitest.config.js             # Vitest config — fileParallelism:false + isolate:false (= Jest --runInBand)
eslint.config.mjs             # ESLint flat config — @sap/cds + TypeScript recommended rules + eslint-config-prettier
.prettierrc.json               # Prettier config: 2-space, single quotes, semi, trailing commas, LF
.prettierignore                # Prettier exclude: gen/, node_modules/, app/router/webapp/, mta_archives/, ams/.dcn/, .pi/, .claude/
.github/workflows/ci.yml      # GitHub Actions: checks + JUnit and MTAR artifacts, opt-in CF deploy
.gitlab-ci.yml                # GitLab CI: lint/typecheck, tests + JUnit, dependency audit, MTAR build, opt-in CF deploy
```

## Layering (adesso BTP Development Guidelines, Level 2)

- `srv/<ServiceName>.cds` — service definition only, top level of `srv/`
- `srv/handler/<ServiceName>.ts` — event registration only (`this.on`/`this.before`/`this.after` calls in `init()`), named exactly like the service. Wired up via an extension-less `@impl: './handler/<ServiceName>'` on the service definition, so `cds watch` can load `.ts` and the production build can load the compiled `.js`.
- `srv/code/<ServiceName>.ts` — actual handler logic (business rules), imported by `srv/handler/<ServiceName>.ts`. This template uses the "smaller projects" flat-file variant (one file per service). Once a service accumulates many handlers, graduate to the "big projects" variant: `srv/code/<ServiceName>/<entity>_<event>_<timing>.ts` (e.g. `items_create_before.ts`), one file per entity/event/timing.
- `srv/annotations/*.cds` — service-model-level CDS annotations (auth, OData capabilities, etc.), one file per concern (e.g. `TemplateServiceAuth.cds`)
- `srv/annotation.cds` — registry file that `using from`-imports every file under `srv/annotations/`
- Fiori UI annotations stay in `app/items/annotations.cds`, NOT in `srv/annotations/` — that's a separate concern (UI rendering vs. service model/auth)
- The UI5 app under `app/items/` intentionally remains JavaScript. Its FPM action modules use plain `.js` because Fiori elements loads them as plain modules; this is separate from the CAP backend TypeScript setup.

This layering is why auth annotations, Fiori annotations, and handler wiring each live in a specific separate file — don't collapse them back into `srv/TemplateService.cds` for convenience.

## Side Effects in Handlers

Never `await` an external call (HTTP request, destination call, outbound service) inside an `on`/`after` handler — those phases still run inside the framework-managed DB transaction, so a slow or failing remote call blocks or falsely-commits the request ([CAP docs: `req.on('succeeded')`](https://cap.cloud.sap/docs/node.js/events#req-on-succeeded)). Defer it instead:

```js
this.after('CREATE', 'Items', (data, req) => {
  req.on('succeeded', async () => {
    // runs after commit, outside the transaction — own try/catch, no veto power
    await notifyExternalSystem(data);
  });
});
```

`succeeded`/`failed`/`done` fire after commit/rollback and can no longer reject the request — use `req.before('commit', ...)` instead if the handler needs to veto.

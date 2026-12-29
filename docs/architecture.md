# Architecture

## Runtime

```
Browser → approuter (app/router, IAS login) → CAP (srv, :4004) → SAP HANA Cloud (HDI container)
                                  └─ mTLS via the .cert. route, IAS X.509 ─┘

Deploy-time tasks (no-start):
  cap-ts-template-ams-policies-deployer → AMS policies (ams/)
  cap-ts-template-db-deployer           → HDI container (gen/db)    [PostgreSQL: postgresql.md]
```

The Fiori app is served as static content by the approuter (`mta.yaml` copies `app/items/webapp` to `app/router/webapp/items` at build time).

## File structure

```
_i18n/                         CAP labels and messages (English fallback + German)
db/schema.cds                  entity items (no namespace → table ITEMS)
db/undeploy.json               HDI undeploy allow-list (never *.hdbtable)
srv/TemplateService.cds        service definition, UIPermissions singleton — no auth
srv/CoreService.cds            userContext() for the landing page (every signed-in user)
srv/annotation.cds             imports everything in srv/annotations/
srv/annotations/TemplateServiceAuth.cds   @requires / @restrict
srv/annotations/TemplateServiceConcurrency.cds   ETag on Items (optimistic locking)
srv/handler/TemplateService.ts handler registration in init()
srv/code/TemplateService.ts    handler logic
app/items/                     Fiori Elements app (annotations.cds = all UI annotations)
app/items/webapp/ext/controller/   FPM actions (.js) and a controller extension (.controller.js)
app/router/                    approuter: xs-app.json (prod), xs-app-local.json (local), start.js,
                               index.html + launcher.js (landing page), logout.html
ams/dcl/                       schema.dcl (root) + cap/basePolicies.dcl
test/                          Vitest integration tests, test/data/ sample CSVs
mta.yaml, mta-*.mtaext         MTA descriptor + DEV/TEST/PROD extensions
.github/workflows/ci.yml       GitHub Actions; .github/rulesets/ branch ruleset
.gitlab-ci.yml                 GitLab CI
scripts/ci/                    CF CLI install + deploy (both CI providers)
scripts/repo/                  one-time GitHub/GitLab repository setup
.cdsrc.json                    CDS profiles: db, auth, audit log
```

## Layering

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

## HTML5 Application Repository — deliberately NOT used

This template serves Fiori app content statically from the approuter (see above) instead of via the **HTML5 Application Repository** (`html5-apps-repo` service + `cds add html5-repo`). That's a deliberate choice, not an oversight:

HTML5 Application Repository's real value shows up in two scenarios — (1) a **content consumer** like SAP Fiori Launchpad / SAP Build Work Zone / Portal service that needs a central content registry to pull app tiles from multiple sources, or (2) **multitenant SaaS**, where app content is deployed once and reused across many tenants. This template has neither: it uses a hand-built vanilla-HTML landing page (`app/router/index.html`), not a Launchpad/Work Zone site, and it's single-tenant. Without one of those two drivers, html5-repo only buys "content deploy decoupled from approuter deploy" — not worth the added infrastructure (two more service instances — `app-host` + `app-runtime` — a second MTA deploy module, a `ui5-task-zipper` build step, and a per-app bundled `xs-app.json`).

**If you later add SAP Build Work Zone / Fiori Launchpad, or go multitenant, here's how to bring it back:**

1. Run `cds add html5-repo`. It correctly scaffolds: the `type: html5` build module (`ui5 build preload --clean-dest` + `ui5-task-zipper`), the `com.sap.application.content` app-deployer module, the `html5-apps-repo` resources (`app-host` + `app-runtime` plans), `parameters.deploy_mode: html5-repo`, and a `cds.requires.html5-repo` entry in `package.json`.
2. **It will NOT touch `app/router/xs-app.json`** if it already has custom routes (like this template's landing-page route) — it silently generates a _fresh_ `xs-app.json` at `app/<ui5-app>/xs-app.json` instead (which also gets bundled into the app zip via `ui5-task-zipper`'s `additionalFiles`). You have to manually replace the `localDir: webapp/items` route in `app/router/xs-app.json` with `service: html5-apps-repo-rt` yourself — diff the file after running the command.
3. Remove the now-redundant `before-all` copy step in `mta.yaml` (`cpSync('app/items/webapp', 'app/router/webapp/items', ...)`) — the html5 module builds and zips the app itself.
4. Leave `xs-app-local.json` untouched — local approuter testing keeps proxying everything to `cds watch` at `:4004` regardless; html5-repo is production-only.
5. MTA module IDs of `type: html5`/`com.sap.application.content` must be alphanumeric — `cds add` derives e.g. `captstemplateitems` from `cap-ts-template` + `items` with hyphens stripped.

---

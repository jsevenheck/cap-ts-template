# Renaming the Template

When using this as a starting point for a new project, rename in this order — search for each old string across the repo:

1. `cap-template` → your app slug. **Search the whole repo** — at minimum: root `package.json` (`name` field, `sapux` array), `app/items/package.json` (the self-referential `"cap-template": "file:../.."` dependency must match the new root `name`), `mta.yaml`, `mta-*.mtaext`, README, AGENTS.md.
2. `TemplateService` → `YourService` (srv/, app/items/annotations.cds, app/router/index.html, test)
3. `TemplateService*` filenames in `srv/` (`srv/TemplateService.cds`, `srv/handler/TemplateService.ts`, `srv/code/TemplateService.ts`, `srv/annotations/TemplateServiceAuth.cds`)
4. `TemplateUser` → your role (`.cdsrc.json`, ams/dcl/cap/basePolicies.dcl, srv/code/TemplateService.ts, srv/annotations/TemplateServiceAuth.cds, app/router/index.html, test)
5. `templateUser` (mocked user) → your camelCase user (`.cdsrc.json`, test)
6. `Items` / `items` → your entity name (everywhere)
7. `app/items/` directory rename + UI5 resource root (`items` → your namespace) in `index.html`, `Component.js`, `manifest.json`, extension files. Also update `app/items/package.json` `name` and the `sapux` entry in the root `package.json`.
8. `/odata/v4/template/` → `/odata/v4/<yourservice>/` (xs-app.json, xs-app-local.json, app/router/index.html, test)
9. `cap.template.items` (manifest.json `sap.app.id`) → `cap.<yourapp>.<entity>`
10. Update `db/schema.cds` and `test/data/<entity>.csv` (sample data) for your real entities
11. SAP HANA Cloud (default): nothing to fill in `mta-*.mtaext` unless several HANA Cloud instances are available (then set `database_id`). For PostgreSQL see [postgresql.md](postgresql.md).

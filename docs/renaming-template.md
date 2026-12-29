# Renaming the Template

Replace in this order, searching the whole repo for each old string (`git grep -n <string>`):

1. **`cap-ts-template`** → your app slug: `package.json` (`name`), `app/items/package.json` (dependency `"cap-ts-template": "file:../.."` must match the new root name), `mta.yaml` (ID, modules, resources, IAS `display-name`), `mta-*.mtaext` (`extends`, `ID`), docs.
2. **`TemplateService`** → your service: file names in `srv/` (`TemplateService.cds`, `handler/`, `code/`, `annotations/TemplateServiceAuth.cds`), `app/items/annotations.cds`, tests.
3. **`/odata/v4/template/`** → `/odata/v4/<service>/`: `app/router/xs-app.json`, `xs-app-local.json`, `launcher.js`, `app/items/webapp/manifest.json` (`dataSources`), tests. CAP derives the path from the service name (`YourService` → `/odata/v4/your/`).
4. **`TemplateUser` / `templateUser`** → your role / mocked user: `.cdsrc.json`, `ams/dcl/cap/basePolicies.dcl`, `srv/code/`, `srv/annotations/`, `app/router/launcher.js`, tests.
5. **`Items` / `items`** → your entity: `db/schema.cds`, `test/data/items.csv`, `srv/`, `app/items/` (folder, `package.json` name, `manifest.json`, `index.html` resource root, `Component.js`, `ext/controller/*`), root `package.json` `sapux`, `mta.yaml` copy step, `xs-app.json` route, `launcher.js` tile.
6. **`cap.template.*`** → `manifest.json` `sap.app.id`, `launcher.js` storage key.
7. **Texts:** landing page title and footer (`app/router/index.html`), `mta.yaml` `description`, `package.json` `description`, `README.md`.

Run `npm test` and `npm run lint:all` afterwards, then `git grep -n -i template` for leftovers (`sap.fe.templates` and CSS `grid-template-*` are SAP/CSS names — keep them).

`CoreService` is generic and keeps its name; only adjust the role names in `srv/code/CoreService.ts`.

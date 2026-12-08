# Adding a New Frontend App

This guide covers everything that needs to be touched when adding a new Fiori Elements app
to the project (e.g. `app/invoices/`, `app/payments/`).

---

## Recommended: Use the SAP Fiori Generator

`@sap/generator-fiori` is already in `devDependencies`. It scaffolds the full app structure
(`webapp/`, `manifest.json`, `Component.js`, `index.html`, `annotations.cds`, `ui5.yaml`) interactively.

**Option A — Terminal:**

```bash
npx yo @sap/fiori:app
```

When prompted for data source, choose "Connect to an OData Service" and point it at:
`http://localhost:4004/odata/v4/template/` (requires `cds watch` to be running).

**Option B — VS Code (recommended):**
Open Command Palette → `Fiori: Open Application Generator`. Same generator with a GUI.

> The generator handles steps 1, 7, 8, and 9 below automatically.
> Steps 2–6 (routing, deployment, landing page) must still be done manually.

---

## Checklist

- [ ] Create app directory structure
- [ ] Register app in `package.json` (`sapux`)
- [ ] Add copy step in `mta.yaml`
- [ ] Add route in `xs-app.json` (production)
- [ ] Add route in `xs-app-local.json` (local dev)
- [ ] Add tile to the landing page
- [ ] Add CDS entity + service projection (if new data)
- [ ] Add `annotations.cds` for the new app

---

## 1. App Directory Structure

Create the new app under `app/<name>/`:

```
app/
  <name>/
    annotations.cds          # ALL Fiori UI annotations for this app — never in srv/
    package.json             # Required for npm workspace (name: "<name>")
    ui5.yaml                 # specVersion 4.0
    webapp/
      Component.js           # extends sap/fe/core/AppComponent
      index.html             # UI5 bootstrap
      manifest.json          # Routing, data source, entity set config
      i18n/
        i18n.properties
```

Use `app/items/` as a reference for all files — copy and adjust names/IDs.

Key replacements when copying from `items`:

- `cap.template.items` → `cap.template.<name>` (app ID in manifest.json)
- `Items` → your entity name
- `ItemsList` / `ItemsObjectPage` → `<Name>List` / `<Name>ObjectPage`
- Set `sap.app.applicationVersion.version` in `manifest.json` to the app's release version

Copy the following controller extension files and update names/paths inside each:

```
app/items/webapp/ext/controller/ListReportExtension.js  → (no changes needed, navigates to /index.html)
app/items/webapp/ext/controller/ObjectPageExtension.js  → (no changes needed, uses window.history.back())
```

---

## 2. `package.json` — Register in `sapux`

Add the new app path so `cds-plugin-ui5` picks it up during `cds watch`:

```json
"sapux": [
  "app/items",
  "app/<name>"
]
```

---

## 3. `mta.yaml` — Add Copy Step

The `before-all` build section copies each app's `webapp/` into the approuter's static folder.
Add a line for the new app alongside the existing `items` copy:

```yaml
build-parameters:
  before-all:
    - builder: custom
      commands:
        - npm ci
        - npx cds build --production
        - node -e "..." # existing CSV cleanup
        - node -e "const fs=require('fs');fs.mkdirSync('app/router/webapp/items',{recursive:true});fs.cpSync('app/items/webapp','app/router/webapp/items',{recursive:true,force:true})"
        # add this line:
        - node -e "const fs=require('fs');fs.mkdirSync('app/router/webapp/<name>',{recursive:true});fs.cpSync('app/<name>/webapp','app/router/webapp/<name>',{recursive:true,force:true})"
```

The `app/router/webapp/` directory is gitignored and rebuilt on every `mbt build`.

---

## 4. `app/router/xs-app.json` — Add Route (Production)

Add a route for the new app before the catch-all route:

```json
{
  "source": "^/<name>/(.*)$",
  "target": "$1",
  "localDir": "webapp/<name>",
  "authenticationType": "ias",
  "cacheControl": "no-cache, no-store, must-revalidate"
}
```

> **`"target": "$1"` is required.** Without it the full URL path is appended to `localDir`,
> causing a double-path bug and 404s.

---

## 5. `app/router/xs-app-local.json` — Add Route (Local Dev)

Same pattern, no `authenticationType`:

```json
{
  "source": "^/<name>/(.*)$",
  "target": "$1",
  "localDir": "webapp/<name>"
}
```

---

## 6. `app/router/index.html` — Add Tile

Add an entry to the `TILE_CONFIG` array and set which roles should see it:

```js
const TILE_CONFIG = [
  {
    key: 'items',
    title: 'Items',
    description: 'Sample Items maintenance — replace with your entity',
    href: '/items/index.html',
    roles: ['Admin', 'TemplateUser'],
  },
  // add your new tile:
  {
    key: '<name>',
    title: '<Display Name>',
    description: '<Short description shown below the title>',
    href: '/<name>/index.html',
    roles: ['Admin'], // which roles should see this tile?
  },
];
```

---

## 7. CDS — Entity + Service Projection

If the new app needs new data, add an entity in `db/schema.cds` and expose it in the service:

```cds
// db/schema.cds
// @cds.persistence.exists   // ← uncomment for production builds only
entity <DbTableName> {
  key id : Integer64;
  // ...
}
```

```cds
// srv/TemplateService.cds
service TemplateService {
  entity Items  as projection on items         { * };
  entity <Name> as projection on <DbTableName> { * };
  // ...
}
```

```cds
// srv/annotations/TemplateServiceAuth.cds
annotate TemplateService.<Name> with @(restrict: [
  { grant: 'READ',   to: ['TemplateUser', 'Admin'] },
  { grant: 'CREATE', to: ['TemplateUser', 'Admin'] },
  { grant: 'UPDATE', to: ['TemplateUser', 'Admin'] },
  { grant: 'DELETE', to: ['Admin'] }
]);
```

> See [postgres-mapping.md](postgres-mapping.md) for table-name derivation, the CDS type mapping and
> the `@cds.persistence.exists` rules.

---

## 8. `app/<name>/annotations.cds` — Fiori Annotations

Minimum required annotations for a working List Report + Object Page:

```cds
using TemplateService as service from '../../srv/TemplateService';

// Draft is required — without it the Create button is never rendered
annotate service.<Name> with @odata.draft.enabled;

// Role-based button visibility (reuse the same UIPermissions singleton)
annotate service.<Name> with @(
  UI.CreateHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canWrite'  } } },
  UI.UpdateHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canWrite'  } } },
  UI.DeleteHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canDelete' } } }
);

// List columns
annotate service.<Name> with @UI.LineItem: [
  { Value: field1 },
  { Value: field2 }
];

// Object page
annotate service.<Name> with @UI.Facets: [
  {
    $Type : 'UI.ReferenceFacet',
    Label : 'Details',
    Target: '@UI.FieldGroup#Details'
  }
];

annotate service.<Name> with @UI.FieldGroup #Details: {
  Data: [
    { Value: field1 },
    { Value: field2 }
  ]
};
```

---

## 9. `manifest.json` — Two Required Settings

Both are required for a usable List Report:

```json
"<Name>List": {
  "name": "sap.fe.templates.ListReport",
  "options": {
    "settings": {
      "entitySet": "<Name>",
      "initialLoad": "Enabled",
      "navigation": {
        "<Name>": {
          "detail": { "route": "<Name>ObjectPage" }
        }
      }
    }
  }
}
```

- **`initialLoad: "Enabled"`** — without this the table is empty on load (user must press "Go")
- **`navigation`** — without this clicking a row only selects it, no Object Page opens

If you copied the controller extensions, add the Home action to `content.header.actions` of the List Report target:

```json
"content": {
  "header": {
    "actions": {
      "CustomNavigateHome": {
        "press": "<name>.ext.controller.ListReportExtension.navigateToHome",
        "text": "Home",
        "enabled": true,
        "visible": true
      }
    }
  }
}
```

And for the Object Page target:

```json
"content": {
  "header": {
    "actions": {
      "CustomBackToList": {
        "press": "<name>.ext.controller.ObjectPageExtension.navigateToList",
        "text": "Back to List",
        "enabled": true,
        "visible": true
      }
    }
  }
}
```

---

## Seed Data (Local Dev)

Add a CSV file matching the entity name for local SQLite seeding:

```
test/data/<DbTableName>.csv
```

`test/data` is dev/test only. Use `db/data/` only for real initial data that must also be deployed to production (on HANA it is overwritten on every deploy — see [deployment.md](deployment.md#initial-data-vs-test-data)).

The file name must match the CDS entity name exactly (no namespace = no prefix).

# Fiori Elements — Key Config

## Localized labels and validation messages

For CDS field titles and UI annotations, use `'{i18n>ItemDescription}'` and define the key in `_i18n/i18n.properties` (English fallback) and `_i18n/i18n_de.properties`. Fiori Elements can use the field title without a duplicate `Label` in every line item. UI5-only texts such as the app title stay in `app/items/webapp/i18n/`.

For a CAP error use a message key, e.g. `req.reject(400, 'ITEM_NAME_EXISTS', 'name')`, with entries in `_i18n/messages.properties` and `_i18n/messages_de.properties`. The field target and HTTP status remain the same for all languages. The integration suite requests OData metadata and triggers a duplicate-name error with English and German `Accept-Language` headers.

## annotations.cds essentials

```cds
// Draft required — without it, Fiori Elements List Report does NOT render the Create button at all.
// UI.CreateHidden can only hide a button that was already rendered by the draft framework.
annotate service.Items with @odata.draft.enabled;
```

## OData Capabilities annotation syntax — CDS dot notation required

`@Capabilities: { InsertRestrictions: { Insertable: true } }` (struct form) does **not** generate OData annotations.
Use dot notation instead:

```cds
annotate service.Items with @Capabilities.InsertRestrictions.Insertable: true;
```

## manifest.json — two required settings

Both `initialLoad` and `navigation` are required for a usable List Report:

```json
"ItemsList": {
  "name": "sap.fe.templates.ListReport",
  "options": {
    "settings": {
      "entitySet": "Items",
      "initialLoad": "Enabled",
      "navigation": {
        "Items": { "detail": { "route": "ItemsObjectPage" } }
      },
      "creationMode": { "name": "NewPage" }
    }
  }
}
```

## xs-app.json — welcomeFile + landing page route

`welcomeFile` points to the custom landing page. Add a dedicated route so the approuter serves `app/router/index.html` directly:

```json
{
  "welcomeFile": "/index.html",
  "authenticationMethod": "route",
  "routes": [
    { "source": "^/index.html$", "localDir": ".", "authenticationType": "ias" },
    ...
  ]
}
```

## FPM Custom Header Actions

Custom buttons are registered in `content.header.actions` (manifest.json) for the List Report and Object Page. Handlers live in `app/items/webapp/ext/controller/`.

Key constraints:

- `press` module name must use the namespace registered in `index.html` `data-sap-ui-resource-roots` (`items.*`, not `cap.template.items.*`)
- File extension must be `.js`, not `.controller.js` — FPMHelper loads as a plain module
- Do NOT also register the same file under `sap.ui5.extends.extensions.sap.ui.controllerExtensions` — that loader expects `.controller.js` and conflicts
- `this.base.getExtensionAPI()` is NOT available in plain FPM action handlers — use `window.history.back()` for back navigation
- FE v4 lifecycle hooks (`onPageReady`, etc.) must be inside `override: {}` — methods placed directly on the extension object are never called by the FE framework

> `content.footer.actions` is **not** used — the List Report footer only renders in edit mode. All persistent actions go in `content.header.actions`.

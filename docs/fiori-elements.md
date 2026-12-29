# Fiori Elements — Key Config

## Localized labels and validation messages

For CDS field titles and UI annotations, use `'{i18n>ItemDescription}'` and define the key in `_i18n/i18n.properties` (English fallback) and `_i18n/i18n_de.properties`. Fiori Elements can use the field title without a duplicate `Label` in every line item. UI5-only texts such as the app title stay in `app/items/webapp/i18n/`.

For a CAP error use a message key, e.g. `req.reject(400, 'ITEM_NAME_EXISTS', 'name')`, with entries in `_i18n/messages.properties` and `_i18n/messages_de.properties`. The field target and HTTP status remain the same for all languages. The integration suite requests OData metadata and triggers a duplicate-name error with English and German `Accept-Language` headers.

UI5-only texts have a German file next to the English one (`webapp/i18n/i18n_de.properties`). Header actions reference them as `{i18n>actionHome}`. Both i18n entries in `manifest.json` list `supportedLocales: ["", "de"]` with `fallbackLocale: ""`, so no missing locale file is requested; add new languages there too. `bundleName` belongs inside `settings`, otherwise the app stays white.

## Flexibility service

The app runs without a launchpad, so there is no layered repository. `index.html` sets `data-sap-ui-flexibility-services` to the `LocalStorageConnector`: saved views and table settings stay in the browser. Revisit this if the app moves into SAP Build Work Zone.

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

## Approuter routes

The app is served by the approuter from `webapp/items` (`^/items/(.*)$` route with `"target": "$1"` — without `target` the full path is appended to `localDir` → 404). Adding another app: [adding-a-new-app.md](adding-a-new-app.md).

## FPM Custom Header Actions

Custom buttons are registered in `content.header.actions` (manifest.json) for the List Report and Object Page. Handlers live in `app/items/webapp/ext/controller/`.

Key constraints:

- `press` module name must use the namespace registered in `index.html` `data-sap-ui-resource-roots` (`items.*`, not `cap.template.items.*`)
- File extension must be `.js`, not `.controller.js` — FPMHelper loads as a plain module
- Do NOT also register the same file under `sap.ui5.extends.extensions.sap.ui.controllerExtensions` — that loader expects `.controller.js` and conflicts
- `this.base.getExtensionAPI()` is NOT available in plain FPM action handlers — use `window.history.back()` for back navigation
- FE v4 lifecycle hooks (`onPageReady`, etc.) must be inside `override: {}` — methods placed directly on the extension object are never called by the FE framework

> `content.footer.actions` is **not** used — the List Report footer only renders in edit mode. All persistent actions go in `content.header.actions`.

## Patterns and traps

- **Dropdowns:** a CDS `enum` alone, even with `Common.ValueListWithFixedValues`, renders as free text. Add `Common.ValueList` pointing to a code list entity.
- **Virtual fields** cannot be sorted or filtered: list them under `Capabilities.SortRestrictions.NonSortableProperties` and `Capabilities.FilterRestrictions.NonFilterableProperties`.
- **Default sort of an object page table:** the facet must target `<nav>/@UI.PresentationVariant`, not `<nav>/@UI.LineItem`.
- **Two tables on one entity in one object page** need two qualified `UI.LineItem`s, otherwise both get the same control ID.
- **Controller extensions** must be `ControllerExtension.extend(...)`. A plain object with `override` is loaded and silently ignored.
- **List routes of further list reports** must be named after the entity set; a free alias gives `Invalid resource path`.
- **Bound actions:** `@restrict` grants must name them. `Core.OperationAvailable` reads fields as `in/<field>`; `Common.SideEffects` targets must exist in `$metadata`.
- **Draft rows showing a UUID:** wire `Common.Text` on the value help key, map the text with `ValueListParameterOut` and refresh it with a side effect.
- **Chart colours:** `UI.ValueCriticality` needs exactly one value per criticality; one value without it drops all colours.
- **Tooltips:** `Common.QuickInfo` appears in table headers, not in object page forms.
- **External links:** add `@HTML5.LinkTarget: '_blank'` to a `UI.DataFieldWithUrl` to open a new tab.
- **Two columns (Flexible Column Layout):** root view `sap.fe.core.rootView.Fcl`, router `sap.f.routing.Router`, library `sap.f`, `controlAggregation` on the targets, and both targets on the detail route. Fiori Elements then adds close and full screen, so drop the Back action.

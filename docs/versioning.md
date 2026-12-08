# Versioning

## Overview

When releasing a new version, keep the application version consistent across the project. The version is shown in the landing-page footer. The Fiori app's manifest also retains its application version as metadata.

## Where to update the version

Update all four locations:

| File                             | Field                                           | Purpose                            |
| -------------------------------- | ----------------------------------------------- | ---------------------------------- |
| `app/items/webapp/manifest.json` | `sap.app.applicationVersion.version`            | Fiori app version metadata         |
| `app/router/index.html`          | hardcoded string such as `v1.0.0` in `<footer>` | Landing-page footer shown to users |
| `package.json` (root)            | `version`                                       | npm / MBT build metadata           |
| `mta.yaml`                       | `version`                                       | MTA deployment artifact            |

## How to bump the version

1. Decide the new version, e.g. `1.1.0`.
2. Update `app/items/webapp/manifest.json`:
   ```json
   "applicationVersion": {
     "version": "1.1.0"
   }
   ```
3. Update `app/router/index.html` — find the footer element:
   ```html
   <footer class="footer">CAP Template &mdash; v1.1.0</footer>
   ```
4. Update root `package.json`:
   ```json
   "version": "1.1.0"
   ```
5. Update `mta.yaml`:
   ```yaml
   version: 1.1.0
   ```

The landing-page footer is a hardcoded string and must be updated manually.

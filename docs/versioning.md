# Versioning

A release version (e.g. `1.1.0`) lives in four places — change all of them together:

| File                             | Field                                | Used for                                          |
| -------------------------------- | ------------------------------------ | ------------------------------------------------- |
| `package.json`                   | `version`                            | npm metadata; manual deploy commands read it      |
| `mta.yaml`                       | `version`                            | MTA archive name `cap-ts-template_<version>.mtar` |
| `app/items/webapp/manifest.json` | `sap.app.applicationVersion.version` | Fiori app metadata                                |
| `app/router/index.html`          | `<footer>` text `v1.0.0`             | shown on the landing page                         |

CI builds always name the archive `archive.mtar`, so a mismatch only breaks the manual `cf deploy mta_archives/cap-ts-template_${VERSION}.mtar` commands — but keep them equal anyway.

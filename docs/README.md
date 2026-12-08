# docs/ — Index

Task-specific guides, kept out of `AGENTS.md`. Open the one relevant to the task
at hand — don't read this folder upfront or end-to-end "just in case".

| Doc                                          | Read this when...                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [architecture.md](architecture.md)           | you need the runtime diagram, the full file tree, or the `srv/` layering rules before restructuring code           |
| [authentication.md](authentication.md)       | you're touching auth: mocked users, AMS/IAS setup, the two-file auth pattern, or `UIPermissions` button visibility |
| [development.md](development.md)             | you're setting up the approuter locally, working with `db.sqlite`, or touching Prettier/ESLint config              |
| [testing.md](testing.md)                     | you're changing test setup and want the Jest→Vitest rationale or the `[test]`-profile-without-AMS decision         |
| [fiori-elements.md](fiori-elements.md)       | you're adding/changing Fiori Elements annotations, manifest settings, or FPM header actions                        |
| [adding-a-new-app.md](adding-a-new-app.md)   | you're adding a new Fiori Elements app to the project                                                              |
| [postgresql.md](postgresql.md)               | you want PostgreSQL instead of the default SAP HANA Cloud (what to change, PG-specific deploy notes)               |
| [postgres-mapping.md](postgres-mapping.md)   | you're mapping CDS onto pre-existing database tables (PostgreSQL, plus HANA synonym pointer)                       |
| [destinations.md](destinations.md)           | you need the CAP backend to call an external API via a BTP Destination                                             |
| [deployment.md](deployment.md)               | you're building/deploying the MTA (SAP HANA Cloud), hybrid testing, rotating IAS certificates, or html5-repo       |
| [ci-cd.md](ci-cd.md)                         | you're setting up GitHub Actions or GitLab CI and optional CF deployments                                          |
| [versioning.md](versioning.md)               | you're bumping a release version                                                                                   |
| [renaming-template.md](renaming-template.md) | you're forking this template for a new project                                                                     |

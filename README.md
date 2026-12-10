# cap-ts-template

Template for SAP CAP apps on SAP BTP Cloud Foundry: Fiori Elements UI, approuter with IAS login, AMS authorization (no XSUAA), SAP HANA Cloud in production (PostgreSQL as a prepared alternative), CI for GitHub Actions and GitLab CI.

## Start a new project from this template

1. Copy the template into a new GitHub or GitLab repository.
2. Create and protect the `development`, `test` and `production` branches: [docs/repository-setup.md](docs/repository-setup.md).
3. Rename the sample (`cap-ts-template`, `TemplateService`, `items`): [docs/renaming-template.md](docs/renaming-template.md).
4. Set up CI/CD and Cloud Foundry deployment: [docs/ci-cd.md](docs/ci-cd.md), [docs/deployment.md](docs/deployment.md).

## Local development

Prerequisites: Node.js 24 (`.nvmrc`). For deployment: `cf` CLI with the MultiApps plugin and `mbt` ([deployment.md](docs/deployment.md#tools)).

```bash
npm ci
npx cds watch
```

| URL                                     | What                                |
| --------------------------------------- | ----------------------------------- |
| http://localhost:4004/items/index.html  | Fiori app                           |
| http://localhost:4004/router/index.html | Landing page                        |
| http://localhost:4004/                  | CAP index page (services, metadata) |

Login is mocked (`.cdsrc.json`), password empty:

| User           | Role           | Read / create / update | Delete |
| -------------- | -------------- | ---------------------- | ------ |
| `admin`        | `Admin`        | ✅                     | ✅     |
| `templateUser` | `TemplateUser` | ✅                     | ❌     |

The full approuter flow, local PostgreSQL, TypeScript and Windows notes: [docs/development.md](docs/development.md).

## Tests and checks

```bash
npm test             # integration tests (Vitest + @cap-js/cds-test)
npm run test:ci      # plus JUnit report in reports/junit.xml
npm run lint:all     # ESLint, UI5 linter, typecheck, Prettier — the CI gate
npm run audit        # npm audit --audit-level=high
```

## Documentation

All guides: [docs/README.md](docs/README.md). Instructions for coding agents: [AGENTS.md](AGENTS.md).

## License

[Apache License 2.0](LICENSE)

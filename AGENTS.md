# AGENTS.md — cap-ts-template

SAP CAP template: Fiori Elements + approuter + IAS/AMS on SAP BTP Cloud Foundry, SAP HANA Cloud in production (PostgreSQL prepared as an alternative), SQLite locally. Projects copy it and replace the `items` sample, `TemplateService` and `cap-ts-template-*` names ([renaming-template.md](docs/renaming-template.md)).

- `@sap/cds` 10, Node.js 24 (`.nvmrc`), Express 5
- TypeScript 6 in `srv/` and `test/`; `app/` (UI5, approuter) and scripts stay JavaScript
- CI for **GitHub Actions and GitLab CI**; MTA deploy to Cloud Foundry

## Commands

```bash
npm ci
cds watch               # CAP + Fiori app on http://localhost:4004 (mocked users admin / templateUser)
npm test                # Vitest integration tests
npm run lint:all        # ESLint + UI5 linter + typecheck + Prettier check (CI gate)
npm run format          # Prettier write
mbt build               # MTA archive; run npm ci afterwards (MBT prunes devDependencies)
```

## Rules

- **Auth:** IAS + AMS only — never XSUAA or `xs-security.json`. `@requires`/`@restrict` live in `srv/annotations/TemplateServiceAuth.cds`, not in the service file. Check roles with `req.user.is('Role')`; `req.user.roles` is empty in production.
- **Layering:** service definition `srv/<Service>.cds`, handler registration `srv/handler/`, logic `srv/code/`, Fiori annotations `app/<app>/annotations.cds` ([architecture.md](docs/architecture.md)). `@impl` paths stay extension-less.
- **Handlers:** no awaited external calls in `on`/`after` — defer with `req.on('succeeded')`.
- **Data:** sample data in `test/data/` (never deployed); `db/data/` is deployed and overwritten on every HANA deploy. Never list `*.hdbtable` in `db/undeploy.json`.
- **Approuter:** no inline `<script>` (CSP); every new static file needs a `localDir` route in `xs-app.json`.
- **GitHub + GitLab:** every change to CI or repository setup is made for both providers.
- **Dependencies:** never downgrade, no `npm audit fix --force`. Use `^` ranges + lockfiles; monthly bot PRs keep them current ([dependency-updates.md](docs/dependency-updates.md)). After changing `app/router/package.json` or `ams/package.json` run `bash scripts/sync-lockfiles.sh`.
- **Production deploy** is always a manual release on both providers — never make it automatic.
- Keep docs in sync with config: when you change a config file, update the doc that describes it.

## Docs

Open only the guide the task needs — index: [docs/README.md](docs/README.md). Known landmines: [pitfalls.md](docs/pitfalls.md).

## Code navigation (Trail)

If Trail is installed, prefer it for navigation and impact analysis: `trail ask "<task>" --source`, `trail grep`, `trail skeleton <file>`, `trail callers <symbol>`, `trail map`; `trail build` if the graph is missing. Commit `.trail/learnings/`, never `.trail/cache/`. Setup: [agent-tooling.md](docs/agent-tooling.md).

# Local Development

## Approuter (optional, for full flow testing)

```bash
cp app/router/default-env.example.json app/router/default-env.json
npm run start:router    # starts approuter at http://localhost:5000, no auth
```

Uses `xs-app-local.json` (`authenticationMethod: none`). The `start.js` script toggles between local and production config via `--local` flag.

`default-env.json` is gitignored. The shipped `default-env.example.json` defines the `cap-backend` destination (`http://localhost:4004`, `forwardAuthToken: true`) that `xs-app-local.json` proxies through — without it the approuter starts but every request returns 500 (no destination resolvable).

## SQLite

```bash
npm run deploy:sqlite   # = cds deploy --to sqlite → creates/updates db.sqlite + seeds CSV
```

`cds watch` auto-deploys schema to `db.sqlite` on startup. Sample data lives in `test/data/items.csv` — CAP loads `test/data` in development and tests only, never in `cds build --production`. Real initial data for production goes to `db/data/` ([deployment.md](deployment.md#initial-data-vs-test-data)).

## Local PostgreSQL (optional)

Production uses SAP HANA Cloud by default (local testing against it: [Hybrid Testing](deployment.md#hybrid-testing-local-app-against-the-cloud-hdi-container)). For smoke-testing against real Postgres constraints/dialect without a BTP binding — e.g. when the project uses the [PostgreSQL alternative](postgresql.md) — this template ships `pg.yml` — SAP's own documented Docker setup for the standard `cds env` profile `[pg]` ([CAP docs: Using Docker](https://cap.cloud.sap/docs/guides/databases-postgres#using-docker)). `.cdsrc.json` maps the `[pg]` profile explicitly to `kind: postgres` with the container's default credentials (`localhost:5432`, `postgres`/`postgres`) — the explicit project config is required because the base `db.kind: sqlite` would otherwise win.

```bash
npm run db:pg:up        # docker compose -f pg.yml up -d --wait
npm run deploy:pg       # cds deploy --profile pg
npm run start:pg        # cds watch --profile pg
npm run db:pg:down      # stop the container
```

This is independent of the SQLite dev flow above — use whichever fits the task; `cds watch` (no flag) still defaults to SQLite.

## Known issue: `cds watch` crash on Windows

`cds watch` combined with `cds-plugin-ui5` has been observed to crash on Windows/Node 24 with `Assertion failed: !_wcsnicmp(...)` (a libuv file-watcher assertion). This isn't an SAP-documented issue — it surfaced empirically on this stack. Excluding `ams/.dcn` from the watcher and pre-compiling DCL reduce but don't fully eliminate it. If you hit it, restarting `cds watch` is the immediate workaround; there's no permanent fix known at this time.

## TypeScript

`srv/` and `test/` use TypeScript (`.ts`), compiled/typed via `@cap-js/cds-typer` + `@cap-js/cds-types`. The UI5 app under `app/items/` intentionally remains plain UI5 JavaScript, while `app/router/` and repo tooling scripts remain plain CJS `.js`. The UI5 app has a separate TypeScript toolchain and is not part of this CAP backend migration.

**Version pin.** `typescript` is pinned to exactly `6.0.3` (not `^6`, not `latest`) in `package.json`. As of this writing, npm's `latest` tag for `typescript` is `7.x` — the new Go-based (`tsgo`) compiler rewrite. `6.0.3` is the last release of the classic JS-based compiler, with a fully mature `typescript-eslint`/`tsx`/`ts-node` ecosystem behind it. Don't bump past it without first checking that `typescript-eslint`'s peer range covers the new version (`npm view typescript-eslint peerDependencies`) and that `tsx`/`cds-tsx` still work with a TS 7 compiler.

**`module`/`moduleResolution`.** `@sap/cds` is CommonJS, and this project's `package.json` has no `"type": "module"`. TypeScript 6.0 changed its _defaults_ for new configs to `module: esnext` — using that here breaks CJS↔ESM interop with `@sap/cds` at runtime. The classic CJS pairing, `module: commonjs` + `moduleResolution: node10`, still works, but TS 6.0 deprecated `node10` as a **hard error** (`TS5107`), not just a warning. `tsconfig.json` therefore uses `module: node16` + `moduleResolution: node16` instead — non-deprecated, and since `package.json` has no `"type": "module"`, `node16` still emits CommonJS for every file (it picks CJS vs ESM per-file from the nearest `package.json`'s `"type"` field). Do not "helpfully" switch either setting.

**`tsconfig.json` vs `tsconfig.cdsbuild.json` vs `tsconfig.test.json`.** `tsconfig.json`'s `include` is scoped to `srv/**/*.ts` only. `tsconfig.cdsbuild.json` is used by the `cds-typer` build task and emits only the backend into `gen/srv`; it explicitly excludes `app`, `gen`, and `test`, so test-only tooling cannot leak into the production build. `tsconfig.test.json` extends the root config and adds `test/**/*.ts` back in, purely for local/CI type-checking (`npm run typecheck`) and editor IntelliSense.

**`@impl` paths stay extension-less.** `srv/TemplateService.cds` references `@impl: './handler/TemplateService'` with no `.ts`/`.js` suffix. `cds watch`/`cds serve` auto-detect `tsconfig.json` and resolve it via `cds-tsx` (`.ts`, dev-time transpile-on-the-fly); after `cds build --production`, the same extension-less path resolves the compiled `.js` in `gen/srv`. Hardcoding either extension breaks the other mode.

**Vitest + `.ts` service handlers.** `@sap/cds` loads the `@impl` module via a plain Node `require()` call internally — that's independent of Vitest's own esbuild transform pipeline, and outside `cds watch`/`cds serve` (which run `cds-tsx`) nothing registers `.ts` support for that `require()`. `test/vitest.setup.ts` (wired via `vitest.config.js`'s `setupFiles`) explicitly registers `tsx`'s CJS require hook (`tsx/cjs/api`) before `cds.test()` runs, so the plain `require()` inside `@sap/cds` can resolve `srv/handler/TemplateService.ts`. Removing that setup file reintroduces a `Cannot find module '.../TemplateService'` failure in `npm test` only (not in `cds watch`).

**Regenerating model types.** `cds-typer` generates `#cds-models/*` (gitignored) from the CDS model. `npm run typecheck` regenerates these files before checking TypeScript, and `npm test` does so via the `pretest` lifecycle script; CI jobs therefore do not depend on locally generated files. Run `npm run generate:types` manually if editor types look stale; `cds build`'s own `typescript` task also regenerates them as part of a full build.

## Code Style (Prettier)

This project uses **Prettier 3** for code formatting. Rules live in `.prettierrc.json` (2-space indent, single quotes, semicolons, trailing commas, LF line endings). Excluded paths in `.prettierignore` mirror the build/local-tooling artefact set: `gen/`, `node_modules/`, `app/router/webapp/`, `mta_archives/`, `ams/.dcn/`, `.pi/`, `.claude/`.

Run `npm run lint` for service code and CDS models in `srv/`, `db/` and `app/`. SAP's recommended model rules come from `@sap/eslint-plugin-cds`; UI5 JavaScript still uses `npm run lint:ui5`. Both are part of `lint:all` on both CI platforms.

ESLint is wired to **not** check formatting (the canonical split: ESLint = code quality, Prettier = formatting). This is done by importing `eslint-config-prettier/flat` as the **last** entry in `eslint.config.mjs`, which disables all ESLint stylistic rules that conflict with Prettier. We deliberately do **not** use `eslint-plugin-prettier` — running Prettier inside ESLint is slower and produces noisier output.

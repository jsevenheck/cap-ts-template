# Testing Setup

## Running tests and generating a JUnit report

`npm test` runs the CAP integration tests and prints the results to the console. To reproduce the CI report locally, run `npm run test:ci`. It runs the same tests and also writes `reports/junit.xml` using Vitest's built-in JUnit reporter. JUnit is the output format; no separate JUnit dependency is needed. The report is generated, not committed.

The `[test]` profile uses in-memory SQLite. CAP deploys the model and loads `test/data/` on startup, so the suite's `test.data.reset` calls never reset the development `db.sqlite` when run with this profile.

## Jest → Vitest (CAP v10)

SAP's `cds.test` docs explicitly recommend migrating from Jest to Vitest: since Chai v6 (used by `cds.test().expect`) is an ESM-only library and Jest still struggles with ESM, `cds.test().expect` under Jest is only a partial emulation of the real Chai API, not the real thing. Under Vitest, Mocha, or Node's built-in test runner, the genuine `chai.expect` (with `chai-subset` and `chai-as-promised`) is used.

- `vitest.config.js` sets `fileParallelism: false` + `isolate: false` as the Vitest v4 equivalent of Jest's `--runInBand` (single shared server instance, avoids AMS DCN recompilation conflicts).
- `hookTimeout: 60000` is required — the default 10s is too short for `cds.test()` to boot the full server incl. AMS DCN compilation on the first run.
- `CDS_TEST_ENV_CHECK=y` is set via `cross-env` in the `test` and `test:watch` scripts — SAP's `cds.test` docs recommend it to catch `cds.env`-loaded-before-`cds.test` mistakes. The check will likely become default in upcoming CAP releases.
- `cross-env` is required because Windows `cmd.exe` doesn't support inline `KEY=value cmd` shell syntax (bash does, but npm scripts run via `cmd.exe` on Windows).
- No `--forceExit` equivalent needed — Vitest shuts down cleanly via `cds.shutdown()` in `cds.test`'s `afterAll` hook.
- The integration test remains runner-agnostic (`describe`/`it`/`beforeEach`/`beforeAll` + `cds.test().expect`) after the migration to `test/template.test.ts`.

See [authentication.md](authentication.md#deliberate-decision-test-profile-without-ams) for why the `[test]` profile assigns roles directly instead of compiling AMS policies.

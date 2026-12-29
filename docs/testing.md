# Testing

`npm test` runs `test/**/*.test.ts` with Vitest against an in-process CAP server (`[test]` profile: in-memory SQLite, data from `test/data/`, mocked users). `npm run test:ci` additionally writes `reports/junit.xml`, which both CI providers publish.

`test/ias.test.ts` starts a second server with `auth: ias` and AMS and calls it with tokens it signs itself. It covers the production sign-in path without a tenant (`test/ias/preload.cjs` replaces the two network calls).

Writes on `Items` need the ETag (`If-Match`) of the version you read.

## Setup decisions

- **Vitest, not Jest:** SAP's [`cds.test` docs](https://cap.cloud.sap/docs/node.js/cds-test) recommend it — Chai 6 is ESM-only, and under Jest `expect` is only an emulation.
- **One shared server:** `vitest.config.js` sets `fileParallelism: false` and `isolate: false`, so all files share one `cds.test()` server (avoids parallel AMS compilation). `hookTimeout: 60000` covers the first server start.
- **`CDS_TEST_ENV_CHECK=y`** (via `cross-env` for Windows) detects `cds.env` being loaded before `cds.test`.
- **Mocked users in `[test]`** (`.cdsrc.json`): `admin`, `templateUser` and `noRoleUser` (authenticated without role → 403). The `[test]` users are merged with the `[development]` users — see [authentication.md](authentication.md#test-users).

## Traps

- **Windows, lower-case drive letter:** started from `c:\\...` instead of `C:\\...`, the run fails with `Cannot read properties of undefined (reading 'config')` and reports no tests. Change into the folder with an upper-case drive letter.

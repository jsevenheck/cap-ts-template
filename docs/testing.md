# Testing

`npm test` runs `test/**/*.test.ts` with Vitest against an in-process CAP server (`[test]` profile: in-memory SQLite, data from `test/data/`, mocked users). `npm run test:ci` additionally writes `reports/junit.xml`, which both CI providers publish.

## Setup decisions

- **Vitest, not Jest:** SAP's [`cds.test` docs](https://cap.cloud.sap/docs/node.js/cds-test) recommend it — Chai 6 is ESM-only, and under Jest `expect` is only an emulation.
- **One shared server:** `vitest.config.js` sets `fileParallelism: false` and `isolate: false`, so all files share one `cds.test()` server (avoids parallel AMS compilation). `hookTimeout: 60000` covers the first server start.
- **`CDS_TEST_ENV_CHECK=y`** (via `cross-env` for Windows) detects `cds.env` being loaded before `cds.test`.
- **Mocked users in `[test]`** (`.cdsrc.json`): `admin`, `templateUser` and `noRoleUser` (authenticated without role → 403). They get roles directly instead of AMS policies — see [authentication.md](authentication.md#test-profile-without-ams).

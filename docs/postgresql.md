# Using PostgreSQL instead of SAP HANA Cloud

The template targets **SAP HANA Cloud** (HDI container) in production by default. PostgreSQL
(SAP BTP PostgreSQL, hyperscaler option) is kept as a prepared, optional alternative — every
PostgreSQL-specific block is still in the repo, just commented out or kept as a dev-only
dependency. This guide lists everything that has to change to switch.

CAP background: [Using PostgreSQL](https://cap.cloud.sap/docs/guides/databases/postgres),
[Using SAP HANA Cloud](https://cap.cloud.sap/docs/guides/databases/hana).

## What is already prepared

| Piece                                            | State in the template                                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `@cap-js/postgres`                               | `devDependency` — powers the local `[pg]` profile only                                                |
| `.cdsrc.json` `db.[pg]`                          | `kind: postgres` + local Docker credentials — keep it, independent of the production choice           |
| `pg.yml` + `db:pg:up` / `deploy:pg` / `start:pg` | Local Docker PostgreSQL — works as-is, see [development.md](development.md#local-postgresql-optional) |
| `mta.yaml`                                       | `cap-ts-template-postgres` resource + `cap-ts-template-postgres-deployer` module commented out        |
| `mta-*.mtaext`                                   | PostgreSQL instance-name override commented out                                                       |

Local development (SQLite) and tests are **not affected** by the choice — only the
`[production]` (and `[hybrid]`) database changes.

## Switch to PostgreSQL — step by step

> **Configuration only — no data migration.** Switching the database config does **not** move data. An already
> populated HANA HDI container stays as-is and is not read anymore; the PostgreSQL database starts empty (or with
> whatever it already contains). Migrate productive data separately (export/import) before going live.
>
> Deleting the old HDI container is **not** part of the switch. Keep it as the fallback until PostgreSQL runs
> stably in production. Only remove it deliberately, after a verified backup, after checking that no app or MTA
> still binds it (`cf service cap-ts-template-db`), and after dropping any rollback plan that relies on it.
> **Never use `cf deploy --delete-services`** while the old container serves as fallback — that option deletes
> services the MTA no longer declares, i.e. `cap-ts-template-db` including its data.

### 1. Dependencies (`package.json`)

`@cap-js/postgres` must be a runtime `dependency` — the CF Node.js buildpack installs production
dependencies only, so as a devDependency the backend fails to start on CF (database driver missing).

```bash
npm install @cap-js/postgres        # moves it from devDependencies to dependencies
npm uninstall @cap-js/hana          # optional — no longer needed
```

Update the `description` in `package.json` if you like.

### 2. CDS config (`.cdsrc.json`)

`.cdsrc.json` is plain JSON (no comments), so change the `db` block by hand. Only `[hybrid]` and
`[production]` change — **keep the `[pg]` block as-is**, otherwise the base `kind: sqlite` wins and the
local PostgreSQL profile breaks:

```jsonc
"db": {
  "kind": "sqlite",
  "[pg]": {                                 // unchanged — local Docker PostgreSQL
    "kind": "postgres",
    "credentials": { "host": "localhost", "port": 5432, "user": "postgres", "password": "postgres", "database": "postgres" }
  },
  "[hybrid]":     { "kind": "postgres" },   // was: hana — or drop [hybrid] entirely
  "[production]": { "kind": "postgres" }    // was: hana
}
```

`cds build --production` now emits `gen/pg/` (PostgreSQL deployer app) instead of `gen/db/`
(HDI artifacts).

### 3. MTA descriptor (`mta.yaml`) — four spots

1. **`cap-ts-template-srv` → `requires`:** replace `- name: cap-ts-template-db` with `- name: cap-ts-template-postgres`.
2. **`cap-ts-template-srv` → `deployed-after`:** replace `- cap-ts-template-db-deployer` with `- cap-ts-template-postgres-deployer`.
3. **Modules:** delete (or comment out) `cap-ts-template-db-deployer` and uncomment `cap-ts-template-postgres-deployer`.
4. **Resources:** delete (or comment out) `cap-ts-template-db` and uncomment `cap-ts-template-postgres`.

The PostgreSQL resource is `org.cloudfoundry.existing-service` — the instance is **not** created
by the MTA, it must already exist (or be shared) in the target space.

### 4. Extension descriptors (DEV, TEST and PROD)

Uncomment the PostgreSQL block and fill in the real CF service instance names:

```yaml
resources:
  - name: cap-ts-template-postgres
    parameters:
      service-name: YOUR_DEV_POSTGRES_INSTANCE_NAME # ← real CF service instance name
```

`mta.yaml` sets `service-name: SET_IN_MTAEXT` as a sentinel — if `cf deploy` fails with
"instance SET_IN_MTAEXT not found", the `-e mta-*.mtaext` flag is missing.

### 5. HANA-only files

`db/undeploy.json` is only read by the HDI deployer — delete it (harmless if kept).

### 6. Verify

```bash
npm install
npx cds build --production
ls gen            # expect: pg/  policies/  srv/   — no db/
grep postgres gen/srv/package.json
mbt validate      # the switched MTA (checks gen/pg exists and all references resolve)
mbt validate -e mta-dev.mtaext    # + extension — YAML/schema only (see note below)
mbt validate -e mta-prod.mtaext

# local end-to-end check against real Postgres
npm run db:pg:up
npx cds env requires.db.kind --profile pg   # → postgres
npm run deploy:pg
npm run start:pg
```

> `mbt validate -e` only checks the extension's YAML syntax and required fields. It does **not** check that
> `extends` matches the MTA `ID`, that the overridden resource/module names exist in `mta.yaml`, or that the CF
> service instance exists — those errors only surface at `cf deploy`. Check the names by eye (and
> `cf service <instance>`) before deploying.

Then build and deploy as described in [deployment.md](deployment.md) (`mbt build`, `cf deploy … -e mta-*.mtaext`).

### 7. Docs

Update the database mentions in `README.md`, `AGENTS.md`, `docs/architecture.md` and the
module/binding tables in `docs/deployment.md` (`cap-ts-template-db-deployer` → `cap-ts-template-postgres-deployer`).

## PostgreSQL-specific deployment notes

### Cross-space PostgreSQL setup (one-time)

If the PostgreSQL instance lives in a **different CF space** than this app, a user with
SpaceDeveloper rights in the **source space** must share it before the first deployment:

```bash
cf target -o <org> -s <source-space>   # space where PostgreSQL lives
cf share-service YOUR_DEV_POSTGRES_INSTANCE_NAME -s <your-target-space>
```

After sharing, the instance appears in `cf services` of the target space and the `mta-dev.mtaext`
binding works without further changes. The sharing persists across deployments.

> `cf share-service` only works within the same CF org. Cross-org sharing is not supported on BTP.

### Attaching to pre-existing tables

If the target database already contains the tables, uncomment `@cds.persistence.exists` in
`db/schema.cds` before the production build — otherwise the deployer tries `CREATE TABLE` and fails.
Table-name derivation and type mapping: [postgres-mapping.md](postgres-mapping.md).

Check the generated DDL before deploying:

```bash
cds deploy --to postgres --dry
```

Expected output — what "correct" looks like:

- `DROP/CREATE TABLE TemplateService_Items_drafts`, `DRAFT_DraftAdministrativeData`, `cds_outbox_Messages` — CAP-managed, safe
- `CREATE VIEW TemplateService_Items AS SELECT ... FROM items` — CAP wraps the existing table in a view

**The critical check:** `items` must **not** appear in any `CREATE TABLE` or `DROP TABLE` statement.
If it does, `@cds.persistence.exists` is missing — stop and fix before deploying.

To recreate the local `db.sqlite` while `@cds.persistence.exists` is active, temporarily comment
it out, run `npm run deploy:sqlite`, then re-activate it.

### Seed data

`test/data/*.csv` is never part of `cds build --production`. Anything in `db/data/*.csv` is
copied to `gen/pg/db/data/` and **re-seeded on every deploy** by the PostgreSQL deployer — keep
only real, deploy-owned configuration data there
([CAP: Initial vs Test Data](https://cap.cloud.sap/docs/guides/databases/initial-data#initial-vs-test-data)).

## Switching back to SAP HANA Cloud

Reverse the steps: `npm install @cap-js/hana` (+ move `@cap-js/postgres` back with
`npm install -D @cap-js/postgres`), set `kind: hana` in `.cdsrc.json`, swap the MTA blocks back,
restore `db/undeploy.json` (or run `cds add hana`, then revert its formatting changes to
`mta.yaml` / `app/router/xs-app.json`).

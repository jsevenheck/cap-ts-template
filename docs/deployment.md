# Deployment Guide — cap-ts-template

## Stack and memory

All modules set `stack: cflinuxfs5`; check with `cf stacks` that your landscape offers it. `srv` gets 512M: `OPTIMIZE_MEMORY` does not reach node, use `NODE_OPTIONS` to tune the heap.

## Overview

This app is deployed as an MTA (Multi-Target Application) to SAP BTP Cloud Foundry.
The deployment targets an **HDI container on SAP HANA Cloud** (created by `cf deploy`, plan `hdi-shared`).
PostgreSQL is a prepared alternative — see [postgresql.md](postgresql.md) for the switch.

Runtime and module overview: [architecture.md](architecture.md). CI/CD-driven deployment: [ci-cd.md](ci-cd.md); this guide covers the manual way and what both have in common.

---

## Prerequisites

### Tools

| Tool                 | Install                                                  |
| -------------------- | -------------------------------------------------------- |
| CF CLI               | https://docs.cloudfoundry.org/cf-cli/install-go-cli.html |
| MBT (MTA Build Tool) | `npm install -g mbt`                                     |
| CF MultiApps plugin  | `cf install-plugin -r CF-Community "multiapps"`          |

Verify:

```bash
cf --version
mbt --version
cf plugins | grep multiapps
```

### Access

- CF space with sufficient quota (3 app instances + 2 task runners)
- SAP HANA Cloud instance available to the target space (see below) and the `hana` / `hdi-shared` entitlement in the subaccount
- IAS tenant with admin rights (for post-deploy policy assignment)

### SAP HANA Cloud instance (one-time)

The MTA only creates the **HDI container** (`cap-ts-template-db`, service `hana`, plan `hdi-shared`) — the
SAP HANA Cloud **database instance** itself must already exist and be usable from the target space:

- Either the instance was created in the same CF space, or
- it runs in the subaccount/other environment and is **mapped** to the target org/space
  (SAP HANA Cloud Central → instance → _Manage Configuration_ → _Instance Mapping_).

Check it:

```bash
cf marketplace -e hana       # plan hdi-shared must be listed
```

If more than one HANA Cloud instance is available to the space, pin the one to use via
`config.database_id` in the target `mta-*.mtaext` (commented example in each file).

> **HANA Cloud (trial/free tier) stops automatically** every night — start it in HANA Cloud Central before deploying.

---

## Pre-Deployment Checklist

Before every production build, verify these things:

### 1. Generated HDI artifacts look right

```bash
npx cds build --production
ls gen/db/src/gen
```

Expect `.hdbtable` / `.hdbview` / `.hdbindex` files for your entities plus CAP's draft and outbox tables.
There must be **no** `data/*.csv` / `.hdbtabledata` unless you deliberately ship initial data in `db/data/`
(see [Initial data vs. test data](#initial-data-vs-test-data)).

### 2. `db/undeploy.json` never lists tables

HDI never deletes artifacts on its own; `db/undeploy.json` is the allow-list of what may be removed
when it disappears from the model (views, indexes, constraints, draft tables).
**Never add `*.hdbtable` entries** — that drops every table not in the current deploy set, including its data
([CAP: Undeploying Artifacts](https://cap.cloud.sap/docs/guides/databases/hana#undeploying-artifacts)).

**Schema changes:** HDI applies `.hdbtable` changes via a temporary table copy — slow for large tables, and
lossy changes (shorter `String`, incompatible type) can fail or truncate. Review such model changes deliberately;
for tables expected to grow large consider `@cds.persistence.journal` (`.hdbmigrationtable`, checked-in migration
versions — [CAP: HDI Schema Evolution](https://cap.cloud.sap/docs/guides/databases/hana#hdi-schema-evolution)).

### 3. Extension files

The DEV, TEST and PROD `.mtaext` files need no placeholders for HANA. Only fill in `database_id` if the
space sees several HANA Cloud instances.

### 4. Version is up to date

If this deployment includes a new release, keep the application version in `package.json`, `mta.yaml`, and the Fiori app's `manifest.json` in sync. Update the hardcoded version in the landing-page footer (`app/router/index.html`) if it is displayed there.

### 5. CF login and correct target space

```bash
cf login -a <api-endpoint>
cf target -o <org> -s <space>
cf marketplace -e hana   # verify the hdi-shared plan is available
```

---

## Build

```bash
npm ci
mbt build
```

This runs internally:

1. `npm ci` — installs dependencies
2. `npx cds build --production` — compiles CDS to `gen/` (`gen/srv` backend, `gen/db` HDI artifacts)
3. MBT packages everything into `mta_archives/cap-ts-template_<version>.mtar` (version read from `mta.yaml`)

> **Note:** The AMS policies deployer uses the `ams/` folder directly (not a generated artifact).
> The MTA deploys the checked-in policies from `ams/`, not the generated copy in `gen/policies/`.

---

## Deploy

The archive filename contains the version from `mta.yaml`. Set a variable first to avoid typos:

```bash
# Bash / macOS / Linux
VERSION=$(node -p "require('./package.json').version")
```

```powershell
# PowerShell (Windows)
$VERSION = node -p "require('./package.json').version"
```

### DEV / TEST

```bash
cf deploy "mta_archives/cap-ts-template_${VERSION}.mtar" -e mta-dev.mtaext
# In the TEST space instead:
cf deploy "mta_archives/cap-ts-template_${VERSION}.mtar" -e mta-test.mtaext
```

### Production

```bash
cf deploy "mta_archives/cap-ts-template_${VERSION}.mtar" -e mta-prod.mtaext
```

The CF Multiapps plugin orchestrates deployment in this order:

1. `cap-ts-template-ams-policies-deployer` — deploys DCL policies to IAS
2. `cap-ts-template-db` — HDI container is created (first deploy only)
3. `cap-ts-template-db-deployer` — deploys tables/views into the HDI container
4. `cap-ts-template-srv` — starts CAP backend (waits for steps 1 and 3 via `deployed-after`)
5. `cap-ts-template` — starts approuter

Monitor deploy progress:

```bash
cf dmol -i <operation-id>   # deployment operation log
cf logs cap-ts-template-srv --recent
```

---

## Post-Deployment: Assign AMS Policies to Users

The deployer registers policy **definitions** (`cap.Admin`, `cap.TemplateUser`) in IAS.
Assigning them to actual users is a **manual step** in the IAS admin cockpit.

1. Open your IAS admin UI: `https://<your-ias-tenant>.accounts.ondemand.com`
2. Navigate to **Applications & Resources → Applications**
3. Select the application `cap-ts-template`
4. Go to **Authorization Policies**
5. Open `cap.Admin` → assign to admin users
6. Open `cap.TemplateUser` → assign to template users

Without this step, all IAS users receive HTTP 403 — the policies exist but no one is assigned.

---

## Verify Deployment

```bash
# All apps should show "started" (deployers show "stopped" — that is correct)
cf apps

# Check CAP backend health (not an OData authorization check)
curl -fsS https://<srv-url>/health

# Open the Fiori app via the approuter (the root URL serves the landing page)
open https://<approuter-url>/items/index.html
```

Expected: Fiori List Report loads (empty on a fresh HDI container — sample rows in `test/data/` are dev-only), IAS login is prompted if not already authenticated.

---

## Rollback

```bash
# List recent operations
cf mta-ops

# Abort an in-progress deployment using the operation ID from cf mta-ops
cf deploy -i <operation-id> -a abort

# Redeploy the previous archive with the target space's descriptor (DEV example)
cf deploy mta_archives/cap-ts-template_<previous-version>.mtar -e mta-dev.mtaext
```

Redeploying an MTAR does not restore database contents. Review schema compatibility and your backup/restore plan before rolling back.

## Optional BTP Audit Log

No Audit Log entitlement, instance or binding is needed by default. Development and tests use the console; hybrid and production disable the audit service. The console is not a production audit sink.

To opt in for a project:

1. Verify the SAP Audit Log service entitlement for the target subaccount (classic `auditlog`, plan `premium` for application writes; check costs).
2. In `.cdsrc.json`, replace `"[production]": { "audit-log": false }` under `requires` with `"[production]": { "audit-log": { "kind": "audit-log-to-restv2" } }`. This adapter from `@cap-js/audit-logging` looks for the `auditlog` binding.
3. Uncomment **both** the `cap-ts-template-audit-log` resource and the backend's matching `requires` entry in `mta.yaml`. Add the appropriate `@PersonalData` annotations or explicit audit events; a binding alone does not audit every request.
4. Rebuild and deploy to a non-production space first; trigger an expected event with test data and verify it in the audit log. See [CAP Audit Logging](https://cap.cloud.sap/docs/guides/security/dpp-audit-logging).

## Hybrid Testing (local app against the cloud HDI container)

```bash
cf login -a <api-endpoint> && cf target -o <org> -s <space>
cds bind -2 cap-ts-template-db        # writes the binding to .cdsrc-private.json ([hybrid] profile)
npm run watch:hybrid               # = cds watch --profile hybrid
```

`.cdsrc.json` maps `[hybrid]` to `kind: hana`; credentials are fetched from CF at startup, nothing secret is
written to disk. Auth stays mocked unless you also bind IAS. See [CAP: Hybrid Testing](https://cap.cloud.sap/docs/tools/cds-bind).

Without a prior MTA deploy, `cds deploy --to hana --profile hybrid` creates and binds a separate HDI container for
local use instead.

> **Only bind a dedicated dev HDI container.** `[hybrid]` is a non-production profile, so a deploy from it also
> loads `test/data/*.csv` — never point it at a shared or productive container.

---

## Module Summary

| CF App / Task                           | Type            | Purpose                     |
| --------------------------------------- | --------------- | --------------------------- |
| `cap-ts-template-srv`                   | App (always-on) | CAP OData backend           |
| `cap-ts-template`                       | App (always-on) | Approuter, IAS auth gateway |
| `cap-ts-template-db-deployer`           | Task (hdb)      | HDI deployment of `gen/db`  |
| `cap-ts-template-ams-policies-deployer` | Task (no-start) | IAS/AMS DCL policy deployer |

## Service Bindings

| CF Service Instance                                   | Plan        | Used by                                          |
| ----------------------------------------------------- | ----------- | ------------------------------------------------ |
| `cap-ts-template-db` (created by MTA, service `hana`) | hdi-shared  | CAP backend, HDI deployer                        |
| `cap-ts-template-ias`                                 | application | srv, approuter, AMS deployer (X.509)             |
| `cap-ts-template-destination`                         | lite        | CAP backend ([destinations.md](destinations.md)) |

---

## Initial data vs. test data

Following [CAP's convention](https://cap.cloud.sap/docs/guides/databases/initial-data#initial-vs-test-data):

| Location          | Purpose                                | Deployed            |
| ----------------- | -------------------------------------- | ------------------- |
| `test/data/*.csv` | sample/test data (e.g. `items.csv`)    | dev + test only     |
| `db/data/*.csv`   | real initial data (code lists, config) | **also production** |

On HANA, `db/data` CSVs become `.hdbtabledata`, and HDI **owns** that data: it is overwritten on every
deploy. Only put data there that users can never modify through the app
([CAP: CSV Data Gets Overridden](https://cap.cloud.sap/docs/guides/databases/hana#csv-data-gets-overridden)).
If you later remove such CSVs, add `"src/gen/**/*.hdbtabledata"` to `db/undeploy.json`.

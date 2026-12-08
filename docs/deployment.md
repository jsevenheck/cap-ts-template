# Deployment Guide — cap-template

## Overview

This app is deployed as an MTA (Multi-Target Application) to SAP BTP Cloud Foundry.
The deployment targets an **HDI container on SAP HANA Cloud** (created by `cf deploy`, plan `hdi-shared`).
PostgreSQL is a prepared alternative — see [postgresql.md](postgresql.md) for the switch.

```
Browser → [Approuter] → [CAP Backend :4004] → [SAP HANA Cloud (HDI container)]
               IAS OAuth2          IAS X.509 mTLS
```

**Deploy-time tasks (no-start modules):**

- `cap-template-ams-policies-deployer` — deploys DCL role policies to IAS/AMS
- `cap-template-db-deployer` — HDI deployer, deploys `gen/db` into the HDI container

---

## Prerequisites

### Tools

| Tool                 | Install                                                  |
| -------------------- | -------------------------------------------------------- |
| CF CLI               | https://docs.cloudfoundry.org/cf-cli/install-go-cli.html |
| MBT (MTA Build Tool) | `npm install -g mbt`                                     |
| CF Multiapps plugin  | `cf install-plugin multiapps`                            |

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

The MTA only creates the **HDI container** (`cap-template-db`, service `hana`, plan `hdi-shared`) — the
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
3. MBT packages everything into `mta_archives/cap-template_<version>.mtar` (version read from `mta.yaml`)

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
cf deploy "mta_archives/cap-template_${VERSION}.mtar" -e mta-dev.mtaext
# In the TEST space instead:
cf deploy "mta_archives/cap-template_${VERSION}.mtar" -e mta-test.mtaext
```

### Production

```bash
cf deploy "mta_archives/cap-template_${VERSION}.mtar" -e mta-prod.mtaext
```

The CF Multiapps plugin orchestrates deployment in this order:

1. `cap-template-ams-policies-deployer` — deploys DCL policies to IAS
2. `cap-template-db` — HDI container is created (first deploy only)
3. `cap-template-db-deployer` — deploys tables/views into the HDI container
4. `cap-template-srv` — starts CAP backend (waits for steps 1 and 3 via `deployed-after`)
5. `cap-template` — starts approuter

Monitor deploy progress:

```bash
cf dmol -i <operation-id>   # deployment operation log
cf logs cap-template-srv --recent
```

---

## Post-Deployment: Assign AMS Policies to Users

The deployer registers policy **definitions** (`cap.Admin`, `cap.TemplateUser`) in IAS.
Assigning them to actual users is a **manual step** in the IAS admin cockpit.

1. Open your IAS admin UI: `https://<your-ias-tenant>.accounts.ondemand.com`
2. Navigate to **Applications & Resources → Applications**
3. Select the application `cap-template`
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
cf deploy mta_archives/cap-template_<previous-version>.mtar -e mta-dev.mtaext
```

---

Redeploying an MTAR does not restore database contents. Review schema compatibility and your backup/restore plan before rolling back.

## Security Decisions

- **IAS redirect URIs** are exact (no `*` prefix, no localhost) because the app is single-tenant; a `*` prefix would also match foreign routes on the shared CF domain. Local development runs without IAS (`xs-app-local.json`). `xsuaa-cross-consumption` is `false` because there are no XSUAA consumers.
- **Approuter**: sign-out via `/do/logout` (landing page link), redirect to `/logout.html`; session timeout 15 min; HSTS set; CSP without `'unsafe-inline'` in `script-src`, so keep scripts in files (`launcher.js`), never inline.
- **`ws` override** in `package.json` and `app/router/package.json`: `@sap/approuter` 23.5.0 pins a vulnerable `ws`. Remove both overrides once an approuter release ships `ws >= 8.22.3`.
- **`tar` advisories (accepted)**: `tar` is an optional peer of `@sap/cds` (`^7.5.6`); fixes exist only in `tar` 8. It is only used for MTX extensibility, which this template does not use. Do not force `tar` 8; update when `@sap/cds` allows it.
- **Audit Log in production is off** because the template stores no personal data. Annotate `@PersonalData` and enable the section below as soon as it does.

## Optional BTP Audit Log

No Audit Log entitlement, instance or binding is needed by default. Development and tests use the console; hybrid and production disable the audit service. The console is not a production audit sink.

To opt in for a project:

1. Verify the SAP Audit Log service entitlement for the target subaccount (classic `auditlog`, plan `premium` for application writes; check costs).
2. In `.cdsrc.json`, replace `"[production]": { "audit-log": false }` under `requires` with `"[production]": { "audit-log": { "kind": "audit-log-to-restv2" } }`. This adapter from `@cap-js/audit-logging` looks for the `auditlog` binding.
3. Uncomment **both** the `cap-template-audit-log` resource and the backend's matching `requires` entry in `mta.yaml`. Add the appropriate `@PersonalData` annotations or explicit audit events; a binding alone does not audit every request.
4. Rebuild and deploy to a non-production space first; trigger an expected event with test data and verify it in the audit log. See [CAP Audit Logging](https://cap.cloud.sap/docs/guides/security/dpp-audit-logging).

## Hybrid Testing (local app against the cloud HDI container)

```bash
cf login -a <api-endpoint> && cf target -o <org> -s <space>
cds bind -2 cap-template-db        # writes the binding to .cdsrc-private.json ([hybrid] profile)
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

| CF App / Task                        | Type            | Purpose                     |
| ------------------------------------ | --------------- | --------------------------- |
| `cap-template-srv`                   | App (always-on) | CAP OData backend           |
| `cap-template`                       | App (always-on) | Approuter, IAS auth gateway |
| `cap-template-db-deployer`           | Task (hdb)      | HDI deployment of `gen/db`  |
| `cap-template-ams-policies-deployer` | Task (no-start) | IAS/AMS DCL policy deployer |

## Service Bindings

| CF Service Instance                                | Plan        | Used by                   |
| -------------------------------------------------- | ----------- | ------------------------- |
| `cap-template-db` (created by MTA, service `hana`) | hdi-shared  | CAP backend, HDI deployer |
| `cap-template-ias`                                 | application | All modules (mTLS X.509)  |

---

## IAS X.509 Client Certificates ("Client Authentication")

In the IAS admin cockpit under **Applications → cap-template → Client Authentication** you will see three X.509 certificates with a validity of ~30 days each. This is expected and normal.

### What are these certificates?

Each `cf deploy` triggers CF to generate a fresh X.509 client certificate for every module that is bound to the IAS service instance with `credential-type: X509_GENERATED` in `mta.yaml`. There are exactly three bindings, one per module:

| Certificate (app-identifier) | Module                               |
| ---------------------------- | ------------------------------------ |
| `srv`                        | `cap-template-srv` (CAP backend)     |
| `approuter`                  | `cap-template` (Approuter)           |
| `ams-policy-deployer`        | `cap-template-ams-policies-deployer` |

These certificates are used for **mTLS** (mutual TLS): the modules authenticate themselves against IAS when requesting OAuth2 tokens via the `cert.*` domain route (e.g. `...-srv.cert.cfapps.eu10.hana.ondemand.com`). Without a valid certificate the token request fails with HTTP 401.

### Why 30 days?

30 days is the default validity for `X509_GENERATED` certificates in the IAS service broker on SAP BTP Cloud Foundry. This is set by the platform — there is no supported parameter in `mta.yaml` to override it for IAS.

> **Note on `validity` / `validity-type` parameters:** These parameters are documented for the **XSUAA** service (SAP Authorization and Trust Management Service, max 30 days). They are **not** documented for the IAS `identity` service and should not be added to the IAS binding config in `mta.yaml`.

### Is an expiring certificate a problem?

**No, under normal deployment cadence.** Every `cf deploy` renews all three certificates automatically — no manual action needed. The 30-day window is a comfortable buffer between deployments.

**It becomes a problem only if the app is restarted (crash, platform maintenance, manual `cf restage`) more than 30 days after the last deploy** and the old certificates are no longer valid. In that case the app boots with expired credentials and all IAS token requests fail (HTTP 401 or 403).

### What to do if certificates are about to expire

Simply redeploy:

```bash
mbt build
VERSION=$(node -p "require('./package.json').version")
cf deploy "mta_archives/cap-template_${VERSION}.mtar" -e mta-dev.mtaext
```

The deploy renews all three certificates and the app restarts with fresh credentials.

### Alternative: X509_PROVIDED (self-managed certificates)

If longer certificate lifetimes are required (e.g. > 1 year), the alternative is `credential-type: X509_PROVIDED` — you manage and upload the certificate yourself. This avoids the 30-day rotation but introduces operational overhead (manual renewal, private key storage). Not recommended unless there is a concrete compliance requirement.

---

## HTML5 Application Repository — deliberately NOT used

This template serves Fiori app content statically from the approuter (see above) instead of via the **HTML5 Application Repository** (`html5-apps-repo` service + `cds add html5-repo`). That's a deliberate choice, not an oversight:

HTML5 Application Repository's real value shows up in two scenarios — (1) a **content consumer** like SAP Fiori Launchpad / SAP Build Work Zone / Portal service that needs a central content registry to pull app tiles from multiple sources, or (2) **multitenant SaaS**, where app content is deployed once and reused across many tenants. This template has neither: it uses a hand-built vanilla-HTML landing page (`app/router/index.html`), not a Launchpad/Work Zone site, and it's single-tenant. Without one of those two drivers, html5-repo only buys "content deploy decoupled from approuter deploy" — not worth the added infrastructure (two more service instances — `app-host` + `app-runtime` — a second MTA deploy module, a `ui5-task-zipper` build step, and a per-app bundled `xs-app.json`).

**If you later add SAP Build Work Zone / Fiori Launchpad, or go multitenant, here's how to bring it back:**

1. Run `cds add html5-repo`. It correctly scaffolds: the `type: html5` build module (`ui5 build preload --clean-dest` + `ui5-task-zipper`), the `com.sap.application.content` app-deployer module, the `html5-apps-repo` resources (`app-host` + `app-runtime` plans), `parameters.deploy_mode: html5-repo`, and a `cds.requires.html5-repo` entry in `package.json`.
2. **It will NOT touch `app/router/xs-app.json`** if it already has custom routes (like this template's landing-page route) — it silently generates a _fresh_ `xs-app.json` at `app/<ui5-app>/xs-app.json` instead (which also gets bundled into the app zip via `ui5-task-zipper`'s `additionalFiles`). You have to manually replace the `localDir: webapp/items` route in `app/router/xs-app.json` with `service: html5-apps-repo-rt` yourself — diff the file after running the command.
3. Remove the now-redundant `before-all` copy step in `mta.yaml` (`cpSync('app/items/webapp', 'app/router/webapp/items', ...)`) — the html5 module builds and zips the app itself.
4. Leave `xs-app-local.json` untouched — local approuter testing keeps proxying everything to `cds watch` at `:4004` regardless; html5-repo is production-only.
5. MTA module IDs of `type: html5`/`com.sap.application.content` must be alphanumeric — `cds add` derives e.g. `captemplateitems` from `cap-template` + `items` with hyphens stripped.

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

## `@sap/ams` must be in `dependencies` (not just `devDependencies`)

`@sap/xssec` v4 silently disables AMS if `@sap/ams` is not present as a runtime dependency → all users get HTTP 403.

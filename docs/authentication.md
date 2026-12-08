# Authentication & Authorization

## Local dev (mocked)

In `.cdsrc.json` — no IAS/AMS connection needed:

```json
"auth": {
  "ams": { "dclRoot": "ams/dcl", "dcnRoot": "ams/.dcn" },
  "[development]": {
    "kind": "mocked",
    "users": {
      "admin":        { "roles": ["Admin"],        "policies": ["cap.Admin"] },
      "templateUser": { "roles": ["TemplateUser"], "policies": ["cap.TemplateUser"] }
    }
  },
  "[production]": { "kind": "ias" }
}
```

Mock users need **both** `roles` (for `@requires` checks) and `policies` (for AMS policy injection).

## Production (IAS + AMS)

- IAS instance: `cap-template-ias` (plan: `application`)
- Never add XSUAA. No `xs-security.json`.
- AMS policies defined in `ams/dcl/cap/basePolicies.dcl`, deployed by the AMS deployer MTA module. `ams/dcl/schema.dcl` must be at the **root** of `ams/dcl/` — not inside `cap/`. Compiled DCN files land in `ams/.dcn/` (gitignored).

```dcl
// ams/dcl/cap/basePolicies.dcl
POLICY Admin { ASSIGN ROLE Admin; }
POLICY TemplateUser { ASSIGN ROLE TemplateUser; }
```

In `mta.yaml`, `cap-template-srv` has `deployed-after: [cap-template-ams-policies-deployer]` — do not remove this.

## Deliberate Decision: `[test]` Profile Without AMS

The `[test]` profile in `.cdsrc.json` assigns roles directly (`roles: ["Admin"]`) instead of using AMS policies (`policies: ["cap.Admin"]`). SAP recommends the policy-based variant for maximum production parity — but that would require Java in the CI image (for `@sap/ams-dev` DCL→DCN compilation).

**Why this is acceptable:** the policies are trivial 1:1 mappings (`cap.Admin` → `Admin`, no Attribute-Based Access Control, no `WHERE` conditions). `roles: ["Admin"]` simulates the end result exactly.

**When to upgrade:** once policies become more complex (e.g. `ASSIGN ROLE Admin WHERE Department = 'Finance'`), add Java via `apt-get install default-jre-headless` in the CI pipeline and switch `[test]` to `policies`. (`.gitlab-ci.yml`'s `test` stage already installs `default-jre-headless` for `@sap/ams-dev`'s DCL→DCN compiler, so CI needs no further change when you do this.)

**Recipe for testing attribute-based (`WHERE`) policies**, per SAP's documented pattern ([CAP docs: Local Testing](https://cap.cloud.sap/docs/guides/security/cap-users#ams-deployment)):

1. Define the restricted policy in the pre-defined `local` package, e.g. `ams/dcl/local/testPolicies.dcl`:
   ```dcl
   POLICY TemplateUserRestricted {
     USE cap.TemplateUser RESTRICT SomeAttribute IN ('AllowedValue');
   }
   ```
   Files under `ams/dcl/local/` are excluded from deployment automatically — add `dcl/local` to `ams/.mtaignore` to also exclude it from the deployer's build artifact.
2. Add a mocked user with that policy under `[development]` in `.cdsrc.json` (not `[test]` — attribute filtering needs the real DCL→DCN compiler, which only runs under the `[development]`/`[production]` auth config).
3. Write the test as `test/*.itest.ts` (excluded from the default `test/**/*.test.ts` Vitest glob) and run it with `CDS_ENV=development` — a dedicated `npm run test:ams` script, e.g. `cross-env CDS_ENV=development vitest run test/ams-policies.itest.ts`.
4. In the test's `beforeAll`, await `cds.services.resolve('AuthorizationService') /* or */ await runtime.ams?.whenReady?.(55)` before firing requests — `@sap/ams` compiles DCL and boots its policy engine asynchronously on first boot, and the first request can otherwise race that startup and intermittently fail.

This isn't shipped as a working example here (it needs a real `WHERE`-filterable attribute on a real entity, which is domain-specific) — treat it as the recipe to reach for once a downstream project actually needs instance-based AMS authorization.

## Common Pattern: Email-Based Identity

If a downstream project needs to match users by email (e.g. for a `createdBy`/approver lookup) rather than by role, centralize the extraction in one function instead of inlining `req.user.attr.email` at every call site:

```js
function userEmail(req) {
  return req.user.attr?.email || req.user.id;
}
```

`req.user.attr` carries IAS token claims (see [CAP docs: `.attr`](https://cap.cloud.sap/docs/node.js/authentication#user-attr)); `req.user.id` is the fallback for mocked/basic-auth users in dev, which don't have `.attr.email`. Log a one-time warning in production if the resolved value has no `@` — it catches IAS claim-mapping drift (a misconfigured attribute mapping silently breaking email-based logic) early instead of failing silently downstream.

## Two-file auth pattern

```cds
// srv/TemplateService.cds — clean service, no auth
@impl: './handler/TemplateService'
service TemplateService {
  entity Items as projection on items { * };

  @odata.singleton
  @cds.persistence.skip
  entity UIPermissions {
    canWrite  : Boolean;  // TemplateUser + Admin
    canDelete : Boolean;  // Admin only
  }

  // Returns the authenticated user's roles — consumed by app/router/index.html
  // to show/hide tiles on the landing page.
  function userContext() returns { roles : array of String; };
}

// srv/annotations/TemplateServiceAuth.cds — auth only
annotate TemplateService with @(requires: ['TemplateUser', 'Admin']);
annotate TemplateService.Items with @(restrict: [
  { grant: 'READ',   to: ['TemplateUser', 'Admin'] },
  { grant: 'CREATE', to: ['TemplateUser', 'Admin'] },
  { grant: 'UPDATE', to: ['TemplateUser', 'Admin'] },
  { grant: 'DELETE', to: ['Admin'] }
]);
```

## Handler registration (`srv/handler/TemplateService.ts`)

`TemplateService` is a `cds.ApplicationService` subclass. All handlers are registered in `init()`, with the actual logic delegated to `srv/code/TemplateService.ts`:

- `this.on('READ', 'UIPermissions', readUIPermissions)` — role-based button visibility
- `this.on('userContext', readUserContext)` — returns current user's roles for the landing page
- `this.before(['CREATE', 'UPDATE'], Items, validateItems)` — validates non-empty + unique name

**Key constraint:** `req.user.roles` is empty with IAS+AMS in production. Always use `req.user.is('RoleName')` instead.

## Role-based button visibility (UIPermissions)

Fiori Elements reads `UIPermissions` at runtime to show/hide Create/Edit/Delete buttons:

```cds
// app/items/annotations.cds
annotate service.Items with @(
  UI.CreateHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canWrite'  } } },
  UI.UpdateHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canWrite'  } } },
  UI.DeleteHidden: { $edmJson: { $Not: { $Path: '/TemplateService.EntityContainer/UIPermissions/canDelete' } } }
);
```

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

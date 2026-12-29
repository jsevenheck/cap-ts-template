# Authentication & Authorization

**IAS** handles login (approuter, OIDC) and service-to-service mTLS; **AMS** maps users to roles via policies in `ams/dcl/`. No XSUAA, no `xs-security.json`.

## Where things live

| What                                       | File                                                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------------------- |
| Roles per service/entity                   | `srv/annotations/TemplateServiceAuth.cds` (`@requires`, `@restrict`)                    |
| Policies (`cap.Admin`, `cap.TemplateUser`) | `ams/dcl/cap/basePolicies.dcl`; `ams/dcl/schema.dcl` stays at the root of `ams/dcl/`    |
| Mocked users                               | `.cdsrc.json` → `requires.auth`                                                         |
| IAS instance and bindings                  | `mta.yaml` → `cap-ts-template-ias`                                                      |
| UI button visibility                       | `UIPermissions` singleton (`srv/code/TemplateService.ts`) + `app/items/annotations.cds` |

- The service file stays free of auth; `srv/annotation.cds` imports `srv/annotations/*`.
- `TemplateService` requires `TemplateUser` or `Admin` — an authenticated user without a policy gets 403. `CoreService` is open to every signed-in user and only returns their own roles (for the landing page).
- Check roles with `req.user.is('Admin')`. `req.user.roles` is empty with IAS + AMS in production.
- `@sap/ams` must be a runtime `dependency`: without it `@sap/xssec` silently disables AMS → 403 for everyone.
- `cap-ts-template-srv` is `deployed-after` the AMS policy deployer — keep that.
- After the first deploy, policies must be **assigned to users in IAS** ([deployment.md](deployment.md#post-deployment-assign-ams-policies-to-users)).
- Fiori Elements hides Create/Edit/Delete via `UI.CreateHidden`/`UpdateHidden`/`DeleteHidden` paths to `UIPermissions/canWrite|canDelete`. This is UI only — `@restrict` is what enforces it.

## Mocked users

`[development]` users have both `roles` (for `@requires`) and `policies` (for AMS): `admin` → `cap.Admin`, `templateUser` → `cap.TemplateUser`. Password is empty.

### Test users

Tests run with the profiles `development` **and** `test`, and CAP merges the two configurations. So `admin` and `templateUser` keep their `[development]` policies and tests do run through AMS; the `roles` under `[test]` are added on top. Both CI pipelines install Java for `@sap/ams-dev`. To test a user without policies, set `"policies": []` for that user under `[test]`.

CAP's mocked auth also ships default users and `"*": true`, which accepts any user name locally. It is never active in production.

### Testing attribute-based policies

Per [CAP: CAP users](https://cap.cloud.sap/docs/guides/security/cap-users):

1. Put test policies into `ams/dcl/local/` (the deployer ignores this package; add `dcl/local` to `ams/.mtaignore` to keep it out of the archive too), e.g. `POLICY TemplateUserRestricted { USE cap.TemplateUser RESTRICT SomeAttribute IN ('AllowedValue'); }`.
2. Add a mocked user with the policy `local.TemplateUserRestricted` under `[test]` or `[development]` in `.cdsrc.json`.
3. Write a normal test and wait for AMS in `beforeAll`, as `test/template.test.ts` does.

Two rules: an entity without an attribute mapping is not filtered at all, and do not rename or move base policies after the first productive deployment, because assignments refer to them by name.

## User attributes

IAS token claims are in `req.user.attr` ([CAP docs](https://cap.cloud.sap/docs/node.js/authentication#user-attr)). If you need the e-mail, read it in one helper, `req.user.attr?.email || req.user.id` (mocked users have no e-mail), instead of at every call site.

## IAS X.509 client certificates

`cap-ts-template-srv`, the approuter and the AMS deployer bind IAS with `credential-type: X509_GENERATED` (app identifiers `srv`, `approuter`, `ams-policy-deployer`). The certificates appear in the IAS cockpit under **Applications → cap-ts-template → Client Authentication** and are used for mTLS token requests via the `.cert.` route.

- Validity: SAP's [identity service reference](https://help.sap.com/docs/cloud-identity-services/cloud-identity-services/reference-information-for-identity-service-of-sap-btp) documents `validity` and `validity-type` for this binding (1–30 days); the template sets neither and gets ~30 days.
- In our experience every `cf deploy` issues new certificates. The risk is an app **restart** (crash, platform maintenance, `cf restage`) more than ~30 days after the last deploy: it starts with expired credentials and IAS token requests fail. Redeploy regularly, or at least before that.
- Long-lived certificates need `X509_PROVIDED` (you upload and rotate the certificate yourself) — only if compliance requires it.

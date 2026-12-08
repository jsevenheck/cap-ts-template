# Common Pitfalls

Quick index — full detail lives in the linked doc.

Everything below is explained in depth in the linked guides; this list exists only so a skim catches the landmine before it's stepped on. Open the linked doc only if the pitfall is actually relevant to the current task — don't read it on spec.

- **Never add XSUAA** (no `xs-security.json`); **never run `ui5 serve` standalone** — use `cds watch`.
- **`@cds.persistence.name` doesn't exist** (rename the CDS entity instead); **CSV seed filenames must match entity names** — [postgres-mapping.md](postgres-mapping.md).
- **AMS deployer path is `ams/`, not `gen/policies`**; **`schema.dcl` must be at `ams/dcl/` root, not `ams/dcl/cap/`**; **`@sap/ams` must be a `dependency`, not devDependency** (`@sap/xssec` v4 silently disables AMS otherwise → 403 for everyone) — [authentication.md](authentication.md), [deployment.md](deployment.md).
- **`req.user.roles` is empty with IAS+AMS in production** — use `req.user.is('RoleName')` — [authentication.md](authentication.md).
- **`welcomeFile` in `xs-app.json` is `/index.html`**, requiring a `"localDir": "."` route; **`localDir` also requires `"target": "$1"`** everywhere else, or the full URL path appends to `localDir` (double-path → 404).
- **`@odata.draft.enabled` is required for the Create button to render at all** (`UI.CreateHidden` can only hide a button draft already rendered); **`draftActivate` doesn't fire as a named event** — register `before('CREATE', 'Items', ...)` instead; **`@Capabilities: {...}` struct syntax doesn't generate OData annotations** — use dot notation — [fiori-elements.md](fiori-elements.md).
- **`initialLoad: "Enabled"` + `navigation` are both required** in manifest.json for a usable List Report — [fiori-elements.md](fiori-elements.md).
- **FPM `content.header.actions` press handlers load as plain `.js`, not `.controller.js`**, and can't share a file with `sap.ui.controllerExtensions` (different loaders); **FE v4 lifecycle hooks must be inside `override: {}`**; **UI5 module namespace must match `index.html`'s `data-sap-ui-resource-roots`** (`items.*`, not the full `sap.app.id`) — [fiori-elements.md](fiori-elements.md).
- **Sample CSVs belong in `test/data/`** (dev/test only); `db/data/` CSVs are deployed to production and on HANA **overwritten on every deploy** (HDI owns `.hdbtabledata`) — [deployment.md](deployment.md#initial-data-vs-test-data).
- **After `mbt build`, run `npm ci`** — MBT can leave `node_modules` inconsistent for local commands.
- **After schema changes, delete `db.sqlite` and re-run `npm run deploy:sqlite`** if draft data disappears.
- **Never `await` external calls inside `on`/`after` handlers** — they still run inside the DB transaction; defer via `req.on('succeeded', ...)` instead — [architecture.md](architecture.md#side-effects-in-handlers).
- **`cds watch` + `cds-plugin-ui5` has an unresolved crash on Windows/Node 24** (libuv assertion) — [development.md](development.md#known-issue-cds-watch-crash-on-windows).
- **Don't bump `typescript` past `6.0.3` or change `module`/`moduleResolution` in `tsconfig.json`** without checking [development.md](development.md#typescript) — TS 6's own defaults (`module: esnext`) break CJS interop with `@sap/cds`, and `moduleResolution: node10` is deprecated (hard error) in TS 6, so `node16` is the only compatible non-deprecated CJS setting. **`@impl` annotations in `srv/*.cds` must stay extension-less** (`'./handler/TemplateService'`, not `.ts`/`.js`) so both `cds-tsx` (dev) and the compiled `.js` (production) resolve.
- **`vitest run` needs `test/vitest.setup.ts` to register `tsx`'s require hook** — `@sap/cds` loads the `@impl` path via a plain Node `require()` internally, which can't resolve `.ts` on its own outside `cds watch`/`cds serve` (those use `cds-tsx`) — [development.md](development.md#typescript).
- **Never inline `<script>` in HTML served by the approuter** — the CSP has no `'unsafe-inline'` for scripts; put code in a file and add a `localDir` route for it — [security.md](security.md#approuter).
- **CI and repo setup exist twice (GitHub + GitLab)** — change `.github/` and `.gitlab-ci.yml` / `scripts/repo/setup-*.sh` together; branch names `development`/`test`/`production` are hard-wired in both — [repository-setup.md](repository-setup.md).
- **Never downgrade a dependency to silence an advisory** (no `npm audit fix --force`) — [security.md](security.md#dependencies).

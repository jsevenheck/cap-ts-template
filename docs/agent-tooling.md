# Agent tooling

Optional. Nothing here is needed to build, test or deploy the app.

## RTK and Trail setup

```powershell
.\scripts\setup-agent-tools.ps1        # Windows
```

```bash
bash scripts/setup-agent-tools.sh      # macOS
```

The scripts install RTK (Rust Token Killer) and the Trail CLI (`@trailhq/trail-code`) for the current user if missing, then **ask** before each global integration: RTK hook for Claude Code, RTK extension for Pi, the third-party `pi-graft` package, a user-scoped Trail MCP server. They never change this repository. Afterwards, in the repo: `trail build` for the code graph.

**Trail wiring:** run `trail init --agents claude pi --team` (preview with `--dry-run`). In the repo it only writes the `SessionStart` hook in `.claude/settings.json` and `.trail/hook.cjs` (both committed); Pi gets Trail as a machine-level hooks extension plus the `trail` CLI, not as an MCP server. Always list **every** agent you use: `--agents` removes Trail's wiring for unlisted agents, including user-level files.

## MCP servers

`.mcp.json` (Claude Code) and `.pi/mcp.json` (Pi) start the CAP, Fiori and UI5 MCP servers via `npx`. They run the latest release within their major version (`@0`, `@1`); a new major is adopted deliberately in both files.

## Agent permissions

`.claude/settings.json` (Claude Code) and `.pi/extensions/policy.ts` (Pi) enforce the same policy:

- **Allowed:** read the repo, edit source/config/docs, `git add`, `git commit`, `git push`.
- **Denied:** `.env*`, local credential files (`default-env.json`, `default-services.json`, `.cdsrc-private.json`), keys and certificates, `node_modules`, logs; editing agent config (`.claude/`, `.mcp.json`, `.pi/`, `.trail/`) and `package-lock.json`; `git reset`, `git rebase`, `rm -rf`, `sudo`; `cf push`, `cf login`, `cds deploy`, `npm publish`.
- Claude Code also denies `chmod`. Pi additionally blocks `git merge`, `git clean`, `git checkout --`, any shell command not on its allowlist, and MCP servers other than `cap`, `ui5`, `fiori`, `trail`.

Agent config is changed by humans only. Trail learnings are still written: `trail note` writes them through the CLI (allowed in both policies); only hand-editing files in `.trail/` is blocked. Because agents may push, the deployment branches must be protected ([repository-setup.md](repository-setup.md)). The `SessionStart` hook runs `.trail/hook.cjs`, which hands over to Trail when it is installed and otherwise only shows the saved learnings.

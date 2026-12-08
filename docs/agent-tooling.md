# Agent tooling

Optional. Nothing here is needed to build, test or deploy the app.

## RTK and Trail setup

```powershell
.\scripts\setup-agent-tools.ps1        # Windows
```

```bash
bash scripts/setup-agent-tools.sh      # macOS
```

The scripts install RTK (Rust Token Killer) and the Trail CLI (`@trailhq/trail-code`) for the current user if missing, then **ask** before each global integration: RTK hook for Claude Code, RTK extension for Pi, the third-party `pi-graft` package, a user-scoped Trail MCP server. They never change this repository. Afterwards, in the repo: `trail build` for the code graph; `trail init --dry-run` to preview Trail's project-local wiring.

## MCP servers

`.mcp.json` (Claude Code) and `.pi/mcp.json` (Pi) start the CAP, Fiori and UI5 MCP servers via `npx` (Pi also Trail). Versions are pinned so that no unreviewed release runs on developer machines; to update, bump the version in both files.

## Agent permissions

**Claude Code** (`.claude/settings.json`):

- **Allowed:** read the repo, edit source/config/docs, `git add`, `git commit`, `git push`.
- **Denied:** `.env*`, keys and certificates, `node_modules`, logs; editing agent config (`.claude/`, `.mcp.json`, `.pi/`, `.trail/`) and `package-lock.json`; `git reset`, `git rebase`, `rm -rf`, `sudo`, `chmod`; `cf push`, `cf login`, `cds deploy`, `npm publish`.

**Pi** (`.pi/extensions/policy.ts`) is stricter on git: `git add`, `commit`, `push`, `merge`, `rebase`, `reset` and `clean` are blocked. It protects `.claude/settings.json`, the policy itself, `package-lock.json`, `.env*` and keys, and only allows the MCP servers `cap`, `ui5`, `fiori` and `trail`.

Agent config is changed by humans only. Because agents may push, the deployment branches must be protected ([repository-setup.md](repository-setup.md)). The `SessionStart` hook runs `.trail/hook.cjs`, which hands over to Trail when it is installed and otherwise only shows the saved learnings.

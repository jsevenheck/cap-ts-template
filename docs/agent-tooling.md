# Agent tooling (RTK, Trail, MCP)

Optional helper scripts install the RTK (Rust Token Killer) and Trail CLIs for the current user and offer global integrations with Claude Code and Pi. They skip installed tools and ask before changing agent configuration. They do **not** run project-local `trail init` or `trail build`.

```powershell
# Windows PowerShell — from this repository
.\scripts\setup-agent-tools.ps1
```

```bash
# macOS — from this repository
bash scripts/setup-agent-tools.sh
```

On Windows, RTK is fetched from the official `rtk-ai/rtk` GitHub release into `~/.local/bin`; that directory is added to the current user's PATH without replacing existing entries. On macOS, the script uses Homebrew if available, otherwise RTK's official installer. Trail is installed with `npm install --global @trailhq/trail-code` (formerly `@nanonets/graft`) if missing. Both scripts verify RTK with `rtk gain` before offering integrations; they do not replace an existing RTK command that fails verification.

The setup offers the official RTK Claude hook and Pi extension, the third-party [`pi-graft`](https://pi.dev/packages/pi-graft) Pi package, and (if Claude Code is installed) a **user-scoped** Trail MCP server. Review the prompts before accepting: global integration modifies files under your home directory / user settings. `pi-graft` is third-party extension code; review its source before installing if needed.

Trail's richer hooks and agent instructions are project-local. In a repository, preview before applying them:

```bash
trail init --dry-run
trail init --agents claude --dry-run  # select Claude Code explicitly
```

To generate this repo's local graph, run `trail build` from its root. The `pi-graft` package documents `trail init --agents agents` for adding Trail instructions to a project's `AGENTS.md`; this is intentionally not run by the global setup script.

## MCP servers

`.mcp.json` (Claude Code) and `.pi/mcp.json` (Pi) start the CAP, Fiori and UI5 MCP servers (Pi also Trail) via `npx`. Versions are **pinned**, not `@latest`, so a new release never runs unreviewed on a developer machine. To update: check the release notes, bump the version in both files, commit. The `ui5` entry uses `cmd /c` and therefore only starts on Windows.

## Agent permissions

`.claude/settings.json` is the project policy for Claude Code (`.pi/extensions/policy.ts` for Pi):

- **Allowed:** reading the repo, editing source/config files, `git add`, `git commit`, `git push`.
- **Denied:** `.env*`, keys/certificates, `node_modules`, logs; editing agent config (`.claude/**`, `.mcp.json`, `.pi/**`, `.trail/**`) and `package-lock.json`; `git reset`/`git rebase`, `rm -rf`, `sudo`, `chmod`; `cf push`/`cf login`, `cds deploy`, `npm publish`.

Because agents may push, the deployment branches must be protected — see [repository-setup.md](repository-setup.md). The `SessionStart` hook runs `.trail/hook.cjs`, which only loads Trail if it is installed (and checks ownership of `~/.trail/install.json`); it exits silently otherwise.

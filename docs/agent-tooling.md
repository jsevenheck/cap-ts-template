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

The CAP server is started with `-p onnxruntime-node@1.30.0`. Without it npm installs a second, newer `onnxruntime-node` next to the one `@huggingface/transformers` pins, and on Windows the server crashes at the first `search_docs` call ("requested API version [31] is not available"). Remove the pin once `npm ls onnxruntime-node` of a fresh install shows a single version.

The first start downloads the embedding model (about 128 MB to `~/.cds/models`). A cold `npx` start can take over 20 seconds; if a server does not connect, reconnect it, or set `MCP_TIMEOUT=60000` in your environment.

## Agent permissions

`.claude/settings.json` (Claude Code) and `.pi/extensions/policy.ts` (Pi) follow the same principle: **everything is allowed unless it is denied**, including all configured MCP servers. Keep both deny lists in sync.

- **Secrets (no read, no edit):** `.env*`, `default-env.json`, `default-services.json`, `.cdsrc-private.json`, keys and certificates, `.git/`. Pi exempts `.env.example`.
- **Commands:** `git merge`, `git rebase`, `git reset`, `git clean`, `git checkout --`, `rm -rf`, `sudo`, `su`; `cf push`, `cf login`, `cds deploy`, `npm publish`.
- **The two policy files themselves** are changed by humans only.
- Pi additionally blocks writing outside the project, `curl … | sh` and tunnels (`ngrok`, `ssh -R`).

Claude Code asks for every tool that is not on its allow list, so its list contains the tools as a whole (`Bash`, `Edit`, …) and one entry per MCP server: add `mcp__<server>` when you add a server to `.mcp.json`.

The deny lists catch mistakes; they are not a sandbox. A script or an npm command can still reach a denied file or command. Because agents may push, the deployment branches must be protected ([repository-setup.md](repository-setup.md)). The `SessionStart` hook runs `.trail/hook.cjs`, which hands over to Trail when it is installed and otherwise only shows the saved learnings.

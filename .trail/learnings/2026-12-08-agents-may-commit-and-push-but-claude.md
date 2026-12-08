---
title: "Agents may commit and push, but only humans change agent configuration"
author: Claude
date: 2026-12-08
branch: ccr-634cdec6-hkabb4
cost: { minutes: 60, tokens: 392156 }
id: l-16d0ec76
scope: repo
status: active
src: agent
touches:
  - ".pi/extensions/policy.ts"
  - docs/agent-tooling.md
  - ".pi/mcp.json"
  - AGENTS.md
  - README.md
  - app/router/index.html
  - docs/README.md
  - docs/adding-a-new-app.md
  - docs/architecture.md
  - docs/authentication.md
---

## Decided
Coding agents (Claude Code and Pi) are allowed to run git add, commit and push without asking. In return, agent configuration is human-only: agents must not edit the Claude settings, the MCP server lists, the Pi policy or the Trail folder. Safety comes from protected deployment branches (development, test, production) in each new repo, not from blocking git.
Trail learnings still work: they are written through the trail CLI, which both policies allow; only hand-editing files in the Trail folder is blocked.

## Tried and ruled out
- Hard-denying git add/commit/push for agents: blocked agents from finishing any task; the user wanted them allowed.
- "ask" for git commands: the user preferred plain allow.
- Relying on branch protection in this template repo itself: it is private on GitHub Free, where protection is not enforced, and settings don't carry over to copies anyway.

## Watch out
- Every repo created from the template must run the repository setup script for its provider, otherwise agents can push straight to deployment branches.
- Claude and Pi policies must stay aligned; change both.

In the code:
- .claude/settings.json: allow Bash(git add/commit/push), deny Edit/Write on .claude/**, .mcp.json, .pi/**, .trail/**
- .pi/extensions/policy.ts: BASH_ALLOW has git add/commit/push and trail; WRITE_DENY covers .claude/, .pi/, .trail/, .mcp.json
- scripts/repo/setup-github.sh, scripts/repo/setup-gitlab.sh, .github/rulesets/deployment-branches.json

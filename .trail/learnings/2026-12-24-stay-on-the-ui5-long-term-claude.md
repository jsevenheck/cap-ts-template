---
title: "Stay on the UI5 long-term support release, not the newest one"
author: Claude
date: 2026-12-24
branch: claude/focused-fermat-4h55te
cost: { minutes: 25, tokens: 187614 }
id: l-0adb3628
scope: repo
status: active
src: agent
touches:
  - ".pi/extensions/package-lock.json"
  - app/items/webapp/index.html
  - ".pi/extensions/policy.ts"
  - docs/agent-tooling.md
---

## Decided
The template follows the newest UI5 long-term support line and only takes its patches. In December 2026 that is 1.148; 1.154 is newer but only has mid-term support, and SAP lists the same end of maintenance (Q3/2027) for both, so switching gains no support time.
Agents may use everything that is not explicitly denied, including the configured MCP servers. Maintaining long allow lists was not worth it. Still denied: secrets, destructive git and shell commands, deploy and publish, and editing the permission files themselves, so an agent cannot lift its own limits.

## Tried and ruled out
TypeScript 7 was left out of the same update round: the current typescript-eslint only supports TypeScript below 6.1. Node type definitions stay on the major of the Node version in use.
Dropping the allow list completely in Claude Code: a tool that is not allowed there is asked about, not permitted. The list therefore names whole tools and each MCP server.

## Watch out
"Mid-term support" is easily mistaken for long-term support. Check the lts flag in SAP's version data, not announcements.
A browser check on a fresh clone fails with "no such table" because the local database file is empty. An in-memory database avoids deploying one.

In the code: version data at https://ui5.sap.com/version.json and versionoverview.json; the pinned URL is in app/items/webapp/index.html. In-memory run: CDS_CONFIG='{"requires":{"db":{"credentials":{"url":":memory:"}}}}' npx cds watch
The deny lists catch mistakes and are not a sandbox. A new MCP server needs its own allow entry in Claude Code.
Claude Code's edit tool cannot change the permission files, so such a change needs a person's explicit approval.
The Pi policy was still on the old strict rules when this was written; its deny-only version was pending approval.

In the code: .claude/settings.json, .pi/extensions/policy.ts, docs/agent-tooling.md

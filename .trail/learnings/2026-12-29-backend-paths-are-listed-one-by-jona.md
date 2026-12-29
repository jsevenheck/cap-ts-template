---
title: "Backend paths are listed one by one, and roles for the landing page need no policy"
author: Jona
date: 2026-12-29
branch: main
cost: { minutes: 17, tokens: 257385 }
id: l-f9c850d8
scope: repo
status: active
src: agent
touches:
  - app/router/xs-app.json
  - docs/authentication.md
  - docs/testing.md
  - ".pi/mcp.json"
  - docs/agent-tooling.md
---

## Decided
The production approuter forwards only explicitly listed backend paths, so a new service stays unreachable until it gets a route. The landing page asks its own small service for the roles, open to every signed-in user, so someone without a policy sees an empty page instead of an error.
Outbound calls are documented as CAP remote services started after the commit, not as direct HTTP client calls.
The CAP MCP server is started with its ONNX runtime held at the version that its embedding library pins. Without that npm installs two versions and the server dies on Windows at the first documentation search, while still connecting fine, so it looks like a flaky connection.

## Tried and ruled out
The earlier claim that test users get roles instead of policies was wrong: a test run has the development and test profiles merged, so policies stay active.
Slow startup was not the cause: with a warm cache all three servers connect in about five seconds.

## Watch out
On Windows, running the tests from a path with a lower-case drive letter fails with no tests found; it looks like a broken setup but is not.
In the code: app/router/xs-app.json, srv/CoreService.cds, docs/authentication.md, docs/testing.md
Drop the pin once a fresh install shows a single runtime version. The client log names only a closed connection; the reason is visible only when the server is run by hand.
In the code: .mcp.json, .pi/mcp.json, docs/agent-tooling.md

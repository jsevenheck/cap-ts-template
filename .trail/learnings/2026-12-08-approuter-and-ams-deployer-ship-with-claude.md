---
title: "Approuter and AMS deployer ship with their own committed lockfiles, generated outside the npm workspace"
author: Claude
date: 2026-12-08
branch: main
cost: { minutes: 9, tokens: 72533 }
id: l-0204b3d8
scope: repo
status: active
src: agent
touches:
  - ".github/workflows/ci.yml"
  - ".gitlab-ci.yml"
  - AGENTS.md
  - ams/package-lock.json
  - app/router/index.html
  - app/router/launcher.js
  - app/router/package-lock.json
  - app/router/xs-app.json
  - docs/ci-cd.md
  - docs/pitfalls.md
---

## Decided
The approuter and the AMS policy deployer are installed by the Cloud Foundry buildpack at staging (the MTA archive carries no node_modules for them). Without a lockfile, CF resolved the caret ranges fresh on every deploy. Both now have a committed package-lock.json, which the buildpack reads ("Installing node modules (package.json + package-lock.json)").
The approuter lockfile must be generated outside the workspace: npm run inside app/router operates on the workspace root and never writes a local lockfile.
MBT is installed from SAP's GitHub release with a sha256 check, because the npm "mbt" package downloads the binary in its install script without any checksum.

## Tried and ruled out
- Vendoring node_modules for the approuter via the npm-ci builder (like the backend): inside the npm workspace, npm installs into the root, not into app/router, so nothing gets vendored.
- Root overrides alone for ws: they only apply to the workspace install, not to CF staging of app/router — hence the extra override in app/router/package.json.

## Watch out
- After changing app/router/package.json or ams/package.json, regenerate the lockfile, otherwise CF installs unpinned again.
- The POST logout with CSRF was verified locally only without login; whether the approuter enforces the token with a real IAS session must be checked on BTP.
- Agent configuration files are blocked for agents by design; in this session even an explicit user OK did not get past the session's safety classifier — the user applies such changes by hand.

In the code:
- app/router/package-lock.json: copy app/router/package.json to an empty folder, `npm install --package-lock-only`, copy package-lock.json back
- ams/package-lock.json: `npm install --package-lock-only --prefix ams`
- scripts/ci/install-mbt.sh (MBT 1.2.53, sha256 from the release's checksums.txt), scripts/ci/install-cf.sh (cf8-cli=8.19.0)
- app/router/xs-app.json logout: logoutMethod POST, csrfProtection true; app/router/launcher.js logout()

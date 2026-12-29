// Loaded into the server process of test/ias.test.ts before CAP starts. Replaces only what needs
// the network: the signing keys of IAS and the policy download from AMS. Checking tokens, deriving
// roles and evaluating policies is the original code. It uses internal paths of @sap/ams and
// @sap/xssec, so a dependency update can break it.
const { mkdirSync } = require('node:fs');
const { IdentityService } = require('@sap/xssec');
const { keys, assignments } = JSON.parse(process.env.IAS_TEST);

IdentityService.prototype.fetchJwks = async () => ({ keys });

const runtime = require('@sap/ams/src/cap/env/amsPluginRuntime');
const AuthorizationManagementService = require('@sap/ams/src/core/AuthorizationManagementService');
mkdirSync(runtime.dcnRoot, { recursive: true }); // missing after a fresh checkout
runtime.ams = AuthorizationManagementService.fromLocalDcn(runtime.dcnRoot, {
  watch: true, // the server compiles the policies while it starts
  assignments,
});

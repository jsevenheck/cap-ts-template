const { defineConfig } = require('vitest/config');

// SAP CAP v10 recommends migrating from Jest to Vitest, since cds.test().expect
// relies on Chai v6 (ESM-only), which Jest can only emulate, not run natively.
// See: https://cap.cloud.sap/docs/node.js/cds-test#expect-in-jest
module.exports = defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.test.ts'],
    exclude: ['gen/**', 'node_modules/**'],
    // Registers tsx's require() hook so @sap/cds can load the .ts service
    // impl (see test/vitest.setup.ts for why this is needed).
    setupFiles: ['./test/vitest.setup.ts'],
    testTimeout: 30000,
    // cds.test() boots a full CAP server incl. AMS DCN compilation in a beforeAll hook,
    // which can exceed Vitest's default 10s hookTimeout.
    hookTimeout: 60000,
    // Single shared cds.test() instance per run (see test/template.test.ts) to avoid
    // AMS DCN recompilation conflicts on Windows — equivalent to Jest's --runInBand.
    fileParallelism: false,
    isolate: false,
  },
});

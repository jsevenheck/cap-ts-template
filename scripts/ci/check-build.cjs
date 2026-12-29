'use strict';
// Run after `cds build --production` or `mbt build`: is gen/srv complete, and free of tests,
// sources and local configuration?
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const built = path.join(root, 'gen/srv');
const filesUnder = (directory) =>
  fs
    .readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)))
    .filter((file) => !file.split(path.sep).includes('node_modules'));

// Every TypeScript source has its JavaScript file.
for (const file of filesUnder(path.join(root, 'srv'))) {
  if (!file.endsWith('.ts') || file.endsWith('.d.ts')) continue;
  const emitted = path.join(built, 'srv', file.replace(/\.ts$/, '.js'));
  assert.ok(fs.existsSync(emitted), `Missing in the build: ${path.relative(root, emitted)}`);
}

// Every @impl of a service resolves to a file.
const csn = JSON.parse(fs.readFileSync(path.join(built, 'srv/csn.json'), 'utf8'));
for (const [name, definition] of Object.entries(csn.definitions)) {
  if (definition.kind !== 'service' || !definition['@impl']?.startsWith('./')) continue;
  const impl = path.join(built, 'srv', `${definition['@impl']}.js`);
  assert.ok(fs.existsSync(impl), `${name}: handler not found, ${definition['@impl']}`);
}

// Nothing local is shipped.
const forbidden = /^(\.env.*|\.cdsrc-private\.json|default-env\.json|default-services\.json)$/;
for (const file of filesUnder(built)) {
  assert.ok(!forbidden.test(path.basename(file)), `Local configuration in the build: ${file}`);
  assert.ok(!file.startsWith(`test${path.sep}`), `Test file in the build: ${file}`);
  assert.ok(!file.endsWith('.ts') || file.endsWith('.d.ts'), `Source file in the build: ${file}`);
}

console.log('Build output is complete and clean.');

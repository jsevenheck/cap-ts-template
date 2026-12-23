'use strict';

const fs = require('fs');
const path = require('path');

const useLocalConfig = process.argv.includes('--local');

// Approuter 24+ answers plain HTTP with 403 (__Host- session cookie). Local runs only: never set
// this in mta.yaml or *.mtaext. Must run before @sap/approuter is loaded.
if (useLocalConfig) process.env.SESSION_COOKIE_HOST_PREFIX ??= 'false';

const approuter = require('@sap/approuter');

const ar = approuter();
const options = { workingDir: __dirname };

if (useLocalConfig) {
  process.argv = process.argv.filter((arg) => arg !== '--local');
  const localConfigPath = path.join(__dirname, 'xs-app-local.json');
  options.xsappConfig = JSON.parse(fs.readFileSync(localConfigPath, 'utf8'));
}

ar.start(options);

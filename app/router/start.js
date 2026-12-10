'use strict';

const fs = require('fs');
const path = require('path');
const approuter = require('@sap/approuter');

const ar = approuter();
const useLocalConfig = process.argv.includes('--local');
const options = { workingDir: __dirname };

if (useLocalConfig) {
  process.argv = process.argv.filter((arg) => arg !== '--local');
  const localConfigPath = path.join(__dirname, 'xs-app-local.json');
  options.xsappConfig = JSON.parse(fs.readFileSync(localConfigPath, 'utf8'));
}

ar.start(options);

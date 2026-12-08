import cds from '@sap/cds/eslint.config.mjs';
import cdsLint from '@sap/eslint-plugin-cds';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier/flat';

export default tseslint.config(
  ...cds.recommended,
  cdsLint.configs.recommended,
  // Scoped to *.ts — the repo also has plain CJS .js files (approuter, tooling
  // scripts) that must keep using require() and aren't part of the CDS/TS boundary.
  {
    files: ['**/*.ts'],
    ignores: ['gen/**'],
    extends: [tseslint.configs.recommended],
  },
  { ignores: ['gen/**'] },
  prettier,
);

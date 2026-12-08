// Vitest's own esbuild transform only covers files it imports directly. @sap/cds
// loads service implementations (the `@impl` annotation) via a plain Node
// require() internally, which can't resolve/transpile .ts on its own — `cds
// watch` papers over this via cds-tsx. Registering tsx's require hook here
// gives that internal require() the same .ts support for the test run.
import { register } from 'tsx/cjs/api';

process.env.CDS_TYPESCRIPT = 'true';
register();

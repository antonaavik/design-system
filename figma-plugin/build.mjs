import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
await build({
  entryPoints: [path('./src/main.mjs')], outfile: path('./dist/main.js'),
  bundle: true, format: 'iife', target: 'es2017', logLevel: 'info',
});

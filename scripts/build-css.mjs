// Usage: node scripts/build-css.mjs [tokens folder] [output file]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fromFiles } from '../core/tokens.mjs';
import { toCss } from '../core/css.mjs';
import { readTokenFiles } from './token-files.mjs';

const [source = 'tokens', out = 'dist/tokens.css'] = process.argv.slice(2);
const doc = fromFiles(readTokenFiles(source));
if (!doc) console.log('No tokens yet, so no CSS was made. Send them from the Figma plugin.');
else {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, toCss(doc));
  console.log(`Wrote ${out}`);
}

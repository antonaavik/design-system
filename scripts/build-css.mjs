// Rebuilds css/tokens.css from tokens/. The plugin does this too, so it is only needed after changing core/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CSS, makeOutput, readOutput } from '../core/output.mjs';
import { readOutputFiles } from './output-files.mjs';

const doc = readOutput(readOutputFiles('.'));
if (!doc) console.log('No tokens yet, so no CSS was made. Send them from the Figma plugin.');
else {
  mkdirSync(dirname(CSS), { recursive: true });
  writeFileSync(CSS, makeOutput(doc)[CSS]);
  console.log(`Wrote ${CSS}`);
}

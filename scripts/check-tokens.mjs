// Usage: node scripts/check-tokens.mjs [folder]   Runs the same rules as the plugin on the token files.
import { fromFiles, toFiles } from '../core/tokens.mjs';
import { verify } from '../core/verify.mjs';
import { readTokenFiles } from './token-files.mjs';

const files = readTokenFiles(process.argv[2] ?? 'tokens');
const doc = fromFiles(files);
if (!doc) console.log('No tokens yet. Send them from the Figma plugin.');
else {
  const { errors, pairs, count } = verify(doc);
  if (!errors.length) {
    const expected = toFiles(doc);
    for (const path of new Set([...Object.keys(files), ...Object.keys(expected)]))
      if (files[path] !== expected[path]) errors.push(`tokens/${path} is not as the plugin writes it. Was it edited by hand?`);
  }
  errors.forEach((e) => console.log(`✗ ${e}`));
  console.log(`${count} variables, ${pairs} contrast checks, ${errors.length} problems`);
  process.exitCode = errors.length ? 1 : 0;
}

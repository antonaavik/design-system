// Usage: node variables/scripts/check-tokens.mjs [project root]
// Runs the plugin's rules on the token files, and checks that the CSS matches them.
import { CSS, makeOutput, readOutput } from '../output.mjs';
import { verify } from '../verify.mjs';
import { readOutputFiles } from './output-files.mjs';

const files = readOutputFiles(process.argv[2] ?? '.');
const doc = readOutput(files);
if (!doc) console.log('No tokens yet. Send them from the Figma plugin.');
else {
  const { errors, pairs, count } = verify(doc);
  if (!errors.length) {
    const expected = makeOutput(doc);
    for (const path of new Set([...Object.keys(files), ...Object.keys(expected)])) {
      if (files[path] === expected[path]) continue;
      errors.push(path === CSS
        ? `${path} does not match tokens/. Rebuild the plugin (npm run build:plugin) and send again, or run npm run build:css if you changed variables/.`
        : `${path} is not as the plugin writes it. Was it edited by hand?`);
    }
  }
  errors.forEach((e) => console.log(`✗ ${e}`));
  console.log(`${count} variables, ${pairs} contrast checks, ${errors.length} problems`);
  process.exitCode = errors.length ? 1 : 0;
}

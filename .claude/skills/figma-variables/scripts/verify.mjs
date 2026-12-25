// Usage: node verify.mjs <variables.json>   Exits 1 if any rule is broken.
import { verify } from '../../../../variables/verify.mjs';
import { readJson } from './lib.mjs';

const { errors, pairs, count } = verify(readJson(process.argv[2]));
errors.forEach((e) => console.log(`✗ ${e}`));
console.log(`${count} variables, ${pairs} contrast checks, ${errors.length} problems`);
process.exitCode = errors.length ? 1 : 0;

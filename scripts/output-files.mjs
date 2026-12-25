import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { isOutput } from '../core/output.mjs';

// { "tokens/brand/insurance.json": "file text", "css/tokens.css": "..." }
export function readOutputFiles(root) {
  return Object.fromEntries(['tokens', 'css'].map((dir) => join(root, dir)).filter(existsSync)
    .flatMap((dir) => readdirSync(dir, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => relative(root, join(f.parentPath, f.name)).split(sep).join('/'))
    .filter(isOutput)
    .map((path) => [path, readFileSync(join(root, path), 'utf8')]));
}

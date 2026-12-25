import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// { "brand/insurance.json": "file text", ... }
export function readTokenFiles(dir) {
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name.endsWith('.json'))
    .map((f) => join(f.parentPath, f.name))
    .map((path) => [relative(dir, path).split(sep).join('/'), readFileSync(path, 'utf8')]));
}

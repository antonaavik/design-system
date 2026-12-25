import { readFileSync } from 'node:fs';

export * from '../../../../variables/lib.mjs';
export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

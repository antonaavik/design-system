import { readFileSync } from 'node:fs';

export * from '../../../../core/lib.mjs';
export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

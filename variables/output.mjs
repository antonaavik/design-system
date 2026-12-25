// Everything the plugin writes to the repository, by path from the project root.
import { toFiles, fromFiles } from './tokens.mjs';
import { toCss } from './css.mjs';

const TOKENS = 'tokens/';
export const CSS = 'css/tokens.css';

export const isOutput = (path) => path === CSS || (path.startsWith(TOKENS) && path.endsWith('.json'));

export const readOutput = (files) => fromFiles(Object.fromEntries(Object.entries(files)
  .filter(([path]) => path.startsWith(TOKENS)).map(([path, text]) => [path.slice(TOKENS.length), text])));

export function makeOutput(doc) {
  const tokens = toFiles(doc);
  return {
    ...Object.fromEntries(Object.entries(tokens).map(([path, text]) => [TOKENS + path, text])),
    // Made from the token files, not from `doc`: JSON can reorder names, and CI only has the files to compare with.
    [CSS]: toCss(fromFiles(tokens)),
  };
}

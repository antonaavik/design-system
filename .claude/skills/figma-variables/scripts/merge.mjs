// Usage: node merge.mjs <out.json> <page0.json> [page1.json ...]
// Joins the pages returned by figma/read.js and checks that nothing was lost or altered while saving.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hash, readJson } from './lib.mjs';

export function merge(pages) {
  const sorted = [...pages].sort((a, b) => a.page - b.page);
  const { pages: total, checksum, collections } = sorted[0];
  if (sorted.length !== total || sorted.some((p, i) => p.page !== i)) throw new Error(`Expected pages 0 to ${total - 1}`);
  if (sorted.some((p) => p.checksum !== checksum)) throw new Error('Figma changed between pages. Read again.');
  const modes = new Map(collections.map((c) => [c.id, c.modes]));
  const variables = sorted.flatMap((p) => p.groups).flatMap(({ collection, type, scopes, description, rows }) =>
    rows.map(([id, name, ...values]) => ({
      id: `VariableID:${id}`, collection, name, type, scopes, description,
      values: Object.fromEntries(modes.get(collection).map((m, i) => [m, values[i]])),
    })));
  if (hash(JSON.stringify({ collections, variables })) !== checksum) throw new Error('Checksum mismatch: a page was not saved exactly. Save it again.');
  return {
    collections: collections.map((c) => ({
      ...c, variables: variables.filter((v) => v.collection === c.id).map(({ collection, ...v }) => v),
    })),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [out, ...files] = process.argv.slice(2);
  const doc = merge(files.map(readJson));
  writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
  console.log(`Saved ${doc.collections.length} collections, ${doc.collections.reduce((n, c) => n + c.variables.length, 0)} variables`);
}

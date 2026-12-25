import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toFiles, fromFiles } from '../tokens.mjs';
import { toCss } from '../css.mjs';
import { CSS, makeOutput, readOutput } from '../output.mjs';
import { changes, count, lines, markdown } from '../changes.mjs';
import { verify } from '../verify.mjs';
import { index } from '../lib.mjs';

// The fixture has no IDs, so give each variable one, as Figma would.
export const fixture = () => {
  const doc = JSON.parse(readFileSync(new URL('./fixture.json', import.meta.url), 'utf8'));
  let n = 0;
  for (const c of doc.collections) for (const v of c.variables) v.id = `VariableID:1:${++n}`;
  return doc;
};
const get = (doc, key) => index(doc).get(key);
const sorted = (doc) => doc.collections.map((c) => ({ name: c.name, modes: c.modes, variables: [...c.variables].map(({ id, name, type, scopes, description, values }) => ({ id, name, type, scopes, description, values })).sort((a, b) => a.name.localeCompare(b.name)) }));

test('token files hold everything and convert back', () => {
  const doc = fixture();
  get(doc, 'Layout.padding/card').description = 'Inside cards';
  const files = toFiles(doc);
  assert.deepEqual(Object.keys(files).sort(), ['brand/budgeting.json', 'brand/insurance.json', 'layout.json', 'primitives.json', 'semantic/dark.json', 'semantic/light.json', 'tokens.resolver.json']);
  assert.deepEqual(sorted(fromFiles(files)), sorted(doc));
  assert.deepEqual(toFiles(fromFiles(files)), files);
  assert.deepEqual(verify(fromFiles(files)).errors, []);
});

test('token values follow the Design Tokens format', () => {
  const files = toFiles(fixture());
  const { primitives } = JSON.parse(files['primitives.json']);
  assert.deepEqual(primitives.alpha['black-50'].$value, { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.502, hex: '#000000' });
  assert.deepEqual(primitives.size[16].$value, { value: 16, unit: 'px' });
  assert.equal(JSON.parse(files['brand/budgeting.json']).brand.primary[600].$value, '{primitives.blue.600}');
});

test('no token files, a missing file and broken JSON are told apart', () => {
  assert.equal(fromFiles({}), null);
  const files = toFiles(fixture());
  assert.throws(() => fromFiles({ ...files, 'layout.json': undefined }), /layout.json is missing/);
  assert.throws(() => fromFiles({ ...files, 'layout.json': '{' }), /layout.json is not valid JSON/);
});

test('CSS keeps the links between layers', () => {
  const css = toCss(fixture());
  const block = (selector) => css.split(`${selector} {`)[1].split('}')[0];
  assert.match(block(':root'), /--primitives-green-600: #15803d;/);
  assert.match(block('[data-brand="insurance"]'), /--brand-primary-600: var\(--primitives-green-600\);/);
  assert.match(block('[data-brand="budgeting"]'), /--brand-primary-600: var\(--primitives-blue-600\);/);
  assert.match(block('[data-theme="dark"]'), /--accent-default: var\(--brand-primary-400\);/);
  assert.match(block('[data-brand]'), /--padding-control: var\(--brand-space-md\);/);
  const defined = new Set([...css.matchAll(/^ {2}(--[\w-]+):/gm)].map((m) => m[1]));
  for (const [, used] of css.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(defined.has(used), used);
});

test('text sizes are in rem and spacing stays in px', () => {
  const doc = fixture();
  const add = (collection, name, value) => { const c = doc.collections.find((x) => x.name === collection); c.variables.push({ id: `t-${collection}-${name}`, name, type: 'FLOAT', scopes: [], description: '', values: Object.fromEntries(c.modes.map((m) => [m, value])) }); };
  add('Primitives', 'size/14', 14);
  add('Brand', 'font-size/sm', '{Primitives.size/14}');
  add('Brand', 'line-height/md', '{Primitives.size/24}');
  add('Layout', 'font-size/control-sm', '{Brand.font-size/sm}');
  const css = toCss(doc);
  assert.match(css, /--brand-font-size-sm: 0\.875rem;/);
  assert.match(css, /--brand-line-height-md: 1\.5rem;/);
  assert.match(css, /--font-size-control-sm: var\(--brand-font-size-sm\);/);
  assert.match(css, /--primitives-size-14: 14px;/);
  assert.match(css, /--brand-space-lg: var\(--primitives-size-24\);/);
  assert.equal(css.match(/rem;/g).length, 4);
});

test('the CSS can be rebuilt exactly from the token files', () => {
  const doc = fixture();
  // Figma lists new variables last, while JSON sorts number-like names.
  doc.collections[0].variables.push({ id: 'new', name: 'size/2', type: 'FLOAT', scopes: [], description: '', values: { Default: 2 } });
  const files = makeOutput(doc);
  assert.match(files[CSS], /--primitives-size-2: 2px;/);
  assert.deepEqual(makeOutput(readOutput(files)), files);
});

test('CSS refuses two variables with the same name', () => {
  const doc = fixture();
  doc.collections[3].variables.push({ ...get(doc, 'Layout.gap/items'), id: 'x', name: 'accent/default' });
  assert.throws(() => toCss(doc), /would both be --accent-default/);
});

test('changes are matched by ID', () => {
  const before = fixture();
  const after = JSON.parse(JSON.stringify(fixture()).replaceAll('green/', 'emerald/'));
  get(after, 'Primitives.blue/600').values.Default = '#1d5fe0';
  get(after, 'Brand.space/md').values.Budgeting = '{Primitives.size/8}';
  after.collections[0].variables = after.collections[0].variables.filter((v) => v.name !== 'red/100');
  after.collections[0].variables.push({ id: 'new', name: 'size/64', type: 'FLOAT', scopes: [], description: '', values: { Default: 64 } });
  const c = changes(before, after);
  assert.deepEqual([c.added.length, c.renamed.length, c.changed.length, c.deleted.length], [1, 11, 2, 1]);
  assert.deepEqual(lines(c).Changed, ['Primitives.blue/600: #2563eb → #1d5fe0', 'Brand.space/md (Budgeting): Primitives.size/12 → Primitives.size/8']);
  assert.equal(count(changes(before, fixture())), 0);
  assert.equal(changes(null, before).added.length, 159);
});

test('the PR text stays within the GitHub limit', () => {
  const doc = fixture();
  for (let i = 0; i < 2000; i++) doc.collections[0].variables.push({ id: `n${i}`, name: `size/extra-${i}`, type: 'FLOAT', scopes: [], description: '', values: { Default: i } });
  const text = markdown(changes(null, doc));
  assert.ok(text.length < 65536);
  assert.match(text, /and 1859 more/);
});

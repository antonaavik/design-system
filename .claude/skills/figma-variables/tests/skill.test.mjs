import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readVariables } from '../../../../variables/read-figma.mjs';
import { mockFigma } from '../../../../variables/tests/mock-figma.mjs';
import { readJson } from '../scripts/lib.mjs';
import { verify } from '../../../../variables/verify.mjs';
import { merge } from '../scripts/merge.mjs';
import { diff, scripts } from '../scripts/plan.mjs';

const source = (f) => readFileSync(new URL(`../scripts/figma/${f}`, import.meta.url), 'utf8');
const fixture = () => readJson(new URL('../../../../variables/tests/fixture.json', import.meta.url));
const AsyncFunction = (async () => {}).constructor;
const run = (code, figma) => new AsyncFunction('figma', code)(figma);
const get = (doc, col, name) => doc.collections.find((c) => c.name === col).variables.find((v) => v.name === name);
const drop = (doc, col, name) => { const c = doc.collections.find((x) => x.name === col); c.variables = c.variables.filter((v) => v.name !== name); };
const total = (ops) => Object.values(ops).flat().length;

async function readPages(figma) {
  const pages = [];
  do pages.push(JSON.parse(JSON.stringify(await run(source('read.js').replace('PAGE = 0', `PAGE = ${pages.length}`), figma))));
  while (pages.length < pages[0].pages);
  return pages;
}
const read = async (figma) => merge(await readPages(figma));
const apply = async (figma, ops) => { for (const s of scripts(ops)) await run(s, figma); };
async function filled() { const figma = mockFigma(); await apply(figma, diff(await read(figma), fixture())); return figma; }

test('the planned variables pass every rule', () => assert.deepEqual(verify(fixture()).errors, []));

const broken = {
  'Semantic skipping Brand': [(d) => { get(d, 'Semantic', 'accent/default').values.Light = '{Primitives.green/600}'; }, /points to Primitives; must point to Brand/],
  'Layout skipping Brand': [(d) => { get(d, 'Layout', 'padding/card').values.Default = '{Primitives.size/16}'; }, /must point to Brand/],
  'raw value in Brand': [(d) => { get(d, 'Brand', 'primary/600').values.Budgeting = '#0000ff'; }, /raw value/],
  'alias in Primitives': [(d) => { get(d, 'Primitives', 'green/600').values.Default = '{Primitives.green/700}'; }, /must hold a raw value/],
  'library alias': [(d) => { get(d, 'Brand', 'primary/600').values.Budgeting = '{External.VariableID:x/1:2}'; }, /points to External/],
  'dangling alias': [(d) => drop(d, 'Primitives', 'green/600'), /does not exist/],
  'missing mode': [(d) => { d.collections[2].modes.pop(); }, /expected Light, Dark/],
  'missing value': [(d) => { get(d, 'Semantic', 'bg/canvas').values.Dark = null; }, /no value/],
  'low contrast': [(d) => { get(d, 'Primitives', 'green/600').values.Default = '#16a34a'; }, /text\/on-solid on accent\/default \[Insurance, Light\]: contrast 3\.\d+/],
  'small touch target': [(d) => { get(d, 'Brand', 'size/touch-min').values.Budgeting = '{Primitives.size/32}'; }, /\[Budgeting\]: 32, needs at least 44/],
  'visible primitive': [(d) => { get(d, 'Primitives', 'green/600').scopes = ['ALL_SCOPES']; }, /must be hidden/],
  'unscoped semantic': [(d) => { get(d, 'Semantic', 'bg/canvas').scopes = ['ALL_SCOPES']; }, /needs specific scopes/],
  'appearance name': [(d) => { get(d, 'Semantic', 'bg/overlay').name = 'bg/dark-green'; }, /named by appearance/],
  'untested text colour': [(d) => { d.collections[2].variables.push({ ...get(d, 'Semantic', 'text/default'), name: 'text/link' }); }, /no contrast pair/],
  'variable that is also a group': [(d) => { d.collections[2].variables.push({ ...get(d, 'Semantic', 'bg/canvas'), name: 'bg/canvas/quiet' }); }, /cannot also be a group/],
  'type mismatch': [(d) => { get(d, 'Brand', 'primary/600').values.Insurance = '{Primitives.size/16}'; }, /COLOR points to FLOAT/],
};
for (const [name, [spoil, expected]] of Object.entries(broken)) test(`verify catches: ${name}`, () => {
  const doc = fixture();
  spoil(doc);
  assert.match(verify(doc).errors.join('\n'), expected);
});

test('write then read gives back exactly the draft', async () => {
  const live = await read(await filled());
  assert.deepEqual(verify(live).errors, []);
  assert.equal(total(diff(live, fixture())), 0);
});

test('a large plan is split and still applies in order', async () => {
  const figma = mockFigma();
  const draft = fixture();
  for (const v of draft.collections.flatMap((c) => c.variables)) v.description = 'x'.repeat(300);
  const files = scripts(diff(await read(figma), draft));
  assert.ok(files.length > 1);
  for (const f of files) { assert.ok(f.length < 50000); await run(f, figma); }
  assert.equal(total(diff(await read(figma), draft)), 0);
});

test('renaming a primitive is one change and keeps its aliases', async () => {
  const figma = await filled();
  const draft = JSON.parse(JSON.stringify(await read(figma)).replaceAll('green/', 'emerald/'));
  const ops = diff(await read(figma), draft);
  assert.equal(ops.rename.length, 11);
  assert.equal(total(ops), 11);
  await apply(figma, ops);
  assert.equal(total(diff(await read(figma), draft)), 0);
});

test('a new variable can take the old name of a renamed one', async () => {
  const figma = await filled();
  const draft = await read(figma);
  get(draft, 'Primitives', 'size/44').name = 'size/touch';
  get(draft, 'Brand', 'size/touch-min').values = { Insurance: '{Primitives.size/touch}', Budgeting: '{Primitives.size/touch}' };
  draft.collections[0].variables.push({ name: 'size/44', type: 'FLOAT', scopes: [], values: { Default: 44 } });
  const ops = diff(await read(figma), draft);
  assert.deepEqual([ops.rename.length, ops.create.length, total(ops)], [1, 1, 2]);
  await apply(figma, ops);
  assert.equal(total(diff(await read(figma), draft)), 0);
});

test('edits, additions and deletions apply', async () => {
  const figma = await filled();
  const draft = await read(figma);
  get(draft, 'Primitives', 'blue/600').values.Default = '#1d5fe0';
  get(draft, 'Layout', 'padding/card').description = 'Inside cards';
  draft.collections[0].variables.push({ name: 'size/64', type: 'FLOAT', scopes: [], values: { Default: 64 } });
  drop(draft, 'Primitives', 'red/100');
  const ops = diff(await read(figma), draft);
  assert.deepEqual([ops.update.length, ops.create.length, ops.delete.length], [2, 1, 1]);
  await apply(figma, ops);
  assert.equal(total(diff(await read(figma), draft)), 0);
});

test('nothing is written if a designer changed the variable meanwhile', async () => {
  const figma = await filled();
  const draft = await read(figma);
  get(draft, 'Primitives', 'blue/500').values.Default = '#111111';
  get(draft, 'Primitives', 'blue/600').values.Default = '#1d5fe0';
  const files = scripts(diff(await read(figma), draft));
  const blue = figma.vars.find((v) => v.name === 'blue/600');
  blue.valuesByMode[Object.keys(blue.valuesByMode)[0]] = { r: 0, g: 0, b: 0, a: 1 };
  const before = JSON.stringify(figma.vars);
  await assert.rejects(run(files[0], figma), /Nothing written.*blue\/600 \[Default\]: value changed/);
  assert.equal(JSON.stringify(figma.vars), before);
});

test('an altered plan or page is refused', async () => {
  const figma = mockFigma();
  const [file] = scripts(diff(await read(figma), fixture()));
  await assert.rejects(run(file.replace('#15803d', '#15803e'), figma), /altered/);
  const big = await filled();
  for (const v of big.vars) v.description = v.name;
  const pages = await readPages(big);
  assert.ok(pages.length > 1);
  assert.throws(() => merge(pages.slice(1)), /Expected pages/);
  pages[0].groups[1].rows[0][2] = '#000000';
  assert.throws(() => merge(pages), /Checksum mismatch/);
});

test('a plan with only one mode per collection leaves no half-made collection', async () => {
  const figma = mockFigma({ maxModes: 1 });
  await assert.rejects(apply(figma, diff(await read(figma), fixture())), /modes only/);
  assert.deepEqual(figma.cols.map((c) => c.name), ['Primitives']);
  assert.equal(figma.vars.length, 0);
});

test('usage finds variables and layers', async () => {
  const figma = await filled();
  const id = figma.vars.find((v) => v.name === 'accent/default').id;
  const target = figma.vars.find((v) => v.name === 'blue/600').id;
  figma.page.nodes.push({ id: '2:1', name: 'Button', boundVariables: { fills: [{ type: 'VARIABLE_ALIAS', id }] } });
  const { uses } = await run(source('usage.js').replace('IDS = []', `IDS = ${JSON.stringify([id, target])}`), figma);
  assert.deepEqual(uses[id].layers, [{ id: '2:1', name: 'Button' }]);
  assert.deepEqual(uses[target].variables, ['primary/600', 'info/600'].filter((n) => figma.vars.some((v) => v.name === n)));
});

test('the skill and the plugin read the same variables', async () => {
  const figma = await filled();
  assert.deepEqual(await readVariables(figma), await read(figma));
});

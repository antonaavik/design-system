import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addButton } from '../src/button.mjs';
import { createFlow } from '../src/flow.mjs';
import { readVariables } from '../../core/read-figma.mjs';
import { mockFigma } from '../../core/tests/mock-figma.mjs';
import { merge } from '../../.claude/skills/figma-variables/scripts/merge.mjs';
import { diff, scripts } from '../../.claude/skills/figma-variables/scripts/plan.mjs';

const config = { owner: 'me', repo: 'ds', base: 'main', fileKey: 'KEY' };
const AsyncFunction = (async () => {}).constructor;
const run = (code, figma) => new AsyncFunction('figma', code)(figma);

// Figma with the planned variables in it, created by the skill's own write script.
async function filledFigma() {
  const figma = mockFigma();
  const draft = JSON.parse(readFileSync(new URL('../../core/tests/fixture.json', import.meta.url), 'utf8'));
  for (const s of scripts(diff({ collections: [] }, draft))) await run(s, figma);
  const store = {};
  figma.root.name = 'Design System';
  figma.fileKey = 'KEY';
  figma.clientStorage = { getAsync: async (k) => store[k], setAsync: async (k, v) => { store[k] = v; }, deleteAsync: async (k) => { delete store[k]; } };
  figma.store = store;
  return figma;
}

// A small in-memory GitHub. Trees are plain { path: text } objects.
function mockGitHub() {
  let n = 0;
  const id = (kind) => `${kind}${++n}`;
  const gh = { trees: { t0: { 'README.md': 'hi' } }, commits: { c0: { tree: 't0', parents: [] } }, refs: { main: 'c0' }, blobs: {}, pulls: [], writes: 0, fail: null };
  gh.files = (branch) => gh.trees[gh.commits[gh.refs[branch]].tree];
  gh.merge = (pr) => { gh.refs.main = gh.refs[pr.head.ref]; pr.state = 'closed'; };
  gh.fetch = async (url, { method, headers, body }) => {
    assert.ok(url.startsWith('https://api.github.com/repos/me/ds/'));
    const path = url.slice('https://api.github.com/repos/me/ds'.length), data = body && JSON.parse(body);
    const reply = (status, value) => ({ ok: status < 300, status, json: async () => value, text: async () => value });
    if (headers.Authorization !== 'Bearer good') return reply(401);
    if (method !== 'GET') gh.writes++;
    const failure = gh.fail?.(method, path);
    if (failure) return reply(failure);
    const [, a, b, c, ...rest] = path.split('?')[0].split('/');
    const branch = rest.join('/');
    if (method === 'GET' && b === 'ref') return gh.refs[branch] ? reply(200, { object: { sha: gh.refs[branch] } }) : reply(404);
    if (method === 'GET' && b === 'trees') return reply(200, { truncated: false, tree: Object.entries(gh.trees[gh.commits[c].tree]).map(([p, t]) => { const sha = id('b'); gh.blobs[sha] = t; return { type: 'blob', path: p, sha }; }) });
    if (method === 'GET' && b === 'blobs') return reply(200, gh.blobs[c]);
    if (method === 'GET' && b === 'commits') return reply(200, { tree: { sha: gh.commits[c].tree } });
    if (method === 'GET' && a === 'pulls') return reply(200, gh.pulls.filter((p) => p.state === 'open').map((p) => ({ ...p, head: { ...p.head, sha: gh.refs[p.head.ref] ?? p.head.sha } })));
    if (method === 'POST' && b === 'trees') {
      const files = { ...gh.trees[data.base_tree] };
      for (const f of data.tree) if (f.sha === null) { if (!files[f.path]) return reply(422); delete files[f.path]; } else files[f.path] = f.content;
      const sha = id('t'); gh.trees[sha] = files; return reply(201, { sha });
    }
    if (method === 'POST' && b === 'commits') { const sha = id('c'); gh.commits[sha] = { tree: data.tree, parents: data.parents }; return reply(201, { sha }); }
    if (method === 'POST' && b === 'refs') { gh.refs[data.ref.replace('refs/heads/', '')] = data.sha; return reply(201, {}); }
    if (method === 'PATCH' && b === 'refs') {
      assert.equal(data.force, false);
      if (!gh.commits[data.sha].parents.includes(gh.refs[branch])) return reply(422);
      gh.refs[branch] = data.sha; return reply(200, {});
    }
    if (method === 'DELETE' && b === 'refs') { delete gh.refs[branch]; return reply(204); }
    if (method === 'POST' && a === 'pulls') { const pr = { number: ++n, state: 'open', html_url: `https://github.com/me/ds/pull/${n}`, body: data.body, head: { ref: data.head, repo: { full_name: 'Me/DS' } } }; gh.pulls.push(pr); return reply(201, pr); }
    if (method === 'PATCH' && a === 'pulls') { gh.pulls.find((p) => p.number === +b).body = data.body; return reply(200, {}); }
    throw new Error(`Unexpected ${method} ${path}`);
  };
  return gh;
}

async function setup({ token = 'good' } = {}) {
  const figma = await filledFigma(), gh = mockGitHub(), posts = [];
  if (token) figma.store['github-token'] = token;
  const handle = createFlow({ figma, fetch: gh.fetch, config, post: (m) => posts.push(m) });
  const act = async (type, extra) => { await handle({ type, ...extra }); return posts.at(-1); };
  const set = (name, value) => { const v = figma.vars.find((x) => x.name === name); v.valuesByMode[Object.keys(v.valuesByMode)[0]] = value; };
  return { figma, gh, posts, act, set };
}
const RED = { r: 1, g: 0, b: 0, a: 1 }, NAVY = { r: 0, g: 0.2, b: 0.6, a: 1 };

test('the plugin reads the same variables as the skill', async () => {
  const figma = await filledFigma();
  const source = readFileSync(new URL('../../.claude/skills/figma-variables/scripts/figma/read.js', import.meta.url), 'utf8').replace('PAGE_CHARS = 12000', 'PAGE_CHARS = 1e9');
  assert.deepEqual(await readVariables(figma), merge([JSON.parse(JSON.stringify(await run(source, figma)))]));
});

test('asks for a token first, then saves it trimmed', async () => {
  const { figma, act } = await setup({ token: null });
  assert.equal((await act('check')).view, 'token');
  assert.equal((await act('save-token', { token: ' good\n' })).view, 'review');
  assert.equal(figma.store['github-token'], 'good');
  assert.equal((await act('forget-token')).view, 'token');
});

test('first send opens a PR, and checking alone writes nothing', async () => {
  const { gh, act } = await setup();
  const review = await act('check');
  assert.equal(review.view, 'review');
  assert.equal(review.groups.Added.length, 158);
  assert.equal(gh.writes, 0);
  const sent = await act('send');
  assert.deepEqual([sent.view, sent.updated], ['sent', false]);
  const [pr] = gh.pulls;
  assert.match(pr.head.ref, /^figma\/variables-\d{8}-\d{6}$/);
  assert.equal(Object.keys(gh.files(pr.head.ref)).length, 9); // 7 token files, the CSS and the README
  assert.match(gh.files(pr.head.ref)['css/tokens.css'], /--accent-default: var\(--brand-primary-600\);/)
  assert.deepEqual(gh.files('main'), { 'README.md': 'hi' });
  assert.equal((await act('check')).view, 'current');
});

test('a second send updates the open PR', async () => {
  const { gh, act, set } = await setup();
  await act('check'); await act('send');
  set('blue/600', NAVY);
  assert.equal((await act('check')).pr.number, gh.pulls[0].number);
  assert.equal((await act('send')).updated, true);
  assert.equal(gh.pulls.length, 1);
  for (const path of ['tokens/primitives.json', 'css/tokens.css']) assert.match(gh.files(gh.pulls[0].head.ref)[path], /#003399/);
});

test('after a merge, only the difference is sent, in a new PR', async () => {
  const { gh, act, set } = await setup();
  await act('check'); await act('send'); gh.merge(gh.pulls[0]);
  assert.equal((await act('check')).view, 'current');
  set('blue/600', NAVY);
  const review = await act('check');
  assert.deepEqual(review.groups.Changed, ['Primitives.blue/600: #2563eb → #003399']);
  assert.equal(review.groups.Added.length, 0);
});

test('a brand that is gone from the PR loses its file', async () => {
  const { gh, act } = await setup();
  await act('check'); await act('send'); gh.merge(gh.pulls[0]);
  gh.files('main')['tokens/brand/old.json'] = '{}';
  assert.equal((await act('check')).view, 'current'); // same variables, nothing to review
  gh.files('main')['tokens/notes.md'] = 'keep';
  gh.trees[gh.commits[gh.refs.main].tree]['tokens/layout.json'] = gh.files('main')['tokens/layout.json'].replace('space.md', 'space.sm');
  await act('check'); await act('send');
  const files = gh.files(gh.pulls[1].head.ref);
  assert.ok(!('tokens/brand/old.json' in files));
  assert.equal(files['tokens/notes.md'], 'keep');
});

test('broken rules stop the send', async () => {
  const { gh, act, set } = await setup();
  await act('check');
  set('accent/default', RED);
  const m = await act('send');
  assert.equal(m.view, 'problems');
  assert.match(m.errors.join(), /accent\/default \[Light\]: raw value #ff0000; must point to Brand/);
  assert.equal(gh.writes, 0);
});

test('a change made after the review is shown before anything is sent', async () => {
  const { gh, act, set } = await setup();
  await act('check');
  set('blue/600', NAVY);
  const m = await act('send');
  assert.equal(m.view, 'review');
  assert.match(m.notice, /Review the list again/);
  assert.equal(gh.writes, 0);
  assert.equal((await act('send')).view, 'sent');
});

test('sending without a review only shows the review', async () => {
  const { gh, act } = await setup();
  assert.equal((await act('send')).view, 'review');
  assert.equal(gh.writes, 0);
});

test('a refused token or missing permission offers a new token and leaves no branch', async () => {
  assert.deepEqual((({ view, auth }) => ({ view, auth }))(await (await setup({ token: 'bad' })).act('check')), { view: 'error', auth: true });
  const { gh, act } = await setup();
  await act('check');
  gh.fail = (method, path) => method === 'POST' && path === '/pulls' && 403;
  const m = await act('send');
  assert.match(m.message, /Contents and Pull requests/);
  assert.deepEqual(Object.keys(gh.refs), ['main']);
});

test('a PR from a fork with the same branch name is ignored', async () => {
  const { gh, act } = await setup();
  gh.pulls.push({ number: 9, state: 'open', html_url: 'x', head: { ref: 'figma/variables-1', sha: 'c0', repo: { full_name: 'evil/ds' } } });
  assert.equal((await act('check')).pr, null);
});

test('refuses to run in another file', async () => {
  const { figma, gh, act } = await setup();
  figma.fileKey = 'OTHER';
  assert.match((await act('check')).message, /only works in the Design-System file/);
  assert.equal(gh.writes, 0);
});

test('adds the button once, only in the right file, and survives missing edit access', () => {
  let data = {}, sets = 0;
  const root = { getRelaunchData: () => data, setRelaunchData: (d) => { data = d; sets++; } };
  addButton({ root, fileKey: 'OTHER' }, config);
  assert.equal(sets, 0);
  addButton({ root, fileKey: 'KEY' }, config);
  addButton({ root, fileKey: 'KEY' }, config);
  assert.equal(sets, 1);
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(data), manifest.relaunchButtons.map((b) => b.command));
  root.getRelaunchData = () => ({});
  root.setRelaunchData = () => { throw new Error('read-only'); };
  addButton({ root, fileKey: 'KEY' }, config);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession } from '../src/shared/session.mjs';
import { componentsFlow } from '../src/components/flow.mjs';
import { findComponent, isComponentWork, readComponent } from '../src/components/read-component.mjs';
import { checkComponent, cleanSpec } from '../src/components/check-component.mjs';
import { componentTables, issueBody, marker } from '../src/components/issue-text.mjs';
import { readVariables } from '../../variables/read-figma.mjs';
import { makeOutput } from '../../variables/output.mjs';
import { filledFigma } from '../../variables/tests/mock-figma.mjs';

const css = readFileSync(new URL('../../css/tokens.css', import.meta.url), 'utf8');
// The real Button and its spec, as read from Figma. Every [part, fact, value] is stored once.
function button() {
  const { facts, spec, ...rest } = JSON.parse(readFileSync(new URL('./button.json', import.meta.url), 'utf8'));
  const variants = rest.variants.map(({ o, f }) => {
    const words = o.split('|'), parts = {};
    for (const [part, fact, value] of f.split(' ').map((i) => facts[i])) (parts[part] ??= {})[fact] = value;
    return { options: Object.fromEntries(words.flatMap((w, i) => (i % 2 ? [] : [[w, words[i + 1]]]))), parts };
  });
  return { component: { ...rest, variants }, spec };
}

test('the real Button passes with its real spec', () => {
  const { component, spec } = button();
  assert.deepEqual(checkComponent(component, cleanSpec(spec, 'Button'), css), []);
});

test('a spec pasted without its title, or with Windows line endings, is the same spec', () => {
  const { spec } = button();
  assert.equal(cleanSpec(spec.replace(/^# Button\n+/, '\n\n').replace(/\n/g, '\r\n'), 'Button'), spec.trim());
});

test('finds each kind of mismatch', () => {
  const { component, spec } = button();
  const problems = (s, c = component, code = css) => checkComponent(c, cleanSpec(s, 'Button'), code).join('\n');
  const changed = (part, fact, value) => { const c = structuredClone(component); c.variants[0].parts[part][fact] = value; return c; };
  assert.match(problems(spec.replace('# Button', '# Input')), /for “Input”, but “Button” is selected/);
  assert.match(problems('hello'), /no sections/);
  assert.match(problems(spec.replace('## Accessibility', '## Other')), /no section “Accessibility”/);
  assert.match(problems(spec.replaceAll('destructive', 'danger')), /does not mention variant “destructive”/);
  assert.match(problems(spec.replaceAll('`accent/hover`', 'None')), /uses accent\/hover, but the spec does not name it/);
  assert.match(problems(spec.replace('`accent/hover`', '`accent/subtle`')), /names accent\/subtle, but the component does not use it/);
  assert.match(problems(spec, changed('Component', 'fill', { fixed: '#ff0000', raw: true })), /Raw value #ff0000 for fill of the component itself in primary, medium, default/);
  assert.match(problems(spec, changed('Component', 'fill', { variable: 'primary/600', collection: 'Brand' })), /Brand\.primary\/600 .*only use Semantic and Layout/);
  assert.match(problems(spec, component, css.replaceAll('--bg-pressed:', '--x:')), /Not in the code yet: bg\/pressed\. /);
  assert.match(problems(`${spec}\n<!-- spec:end -->`), /remove them/);
});

test('the issue holds the exact spec and every variable, and shows only what a value depends on', () => {
  const { component, spec } = button();
  const body = issueBody(component, spec, 'KEY');
  assert.ok(body.startsWith(marker('16:52')));
  assert.equal(body.split('<!-- spec:start -->\n')[1].split('\n<!-- spec:end -->')[0], spec);
  const tables = componentTables(component);
  assert.match(tables, /- layout: row/);
  assert.match(tables, /\| \*\*size\*\* \| .*\*\*corners\*\*/);
  assert.match(tables, /\| destructive \| pressed \| `danger\/solid-pressed` \|/);
  assert.match(tables, /\| tertiary \| default \| – \| – \|/); // no fill is said, not left out
  assert.doesNotMatch(tables.split('#### focus-ring')[1], /hover/);
  for (const v of component.variants) for (const facts of Object.values(v.parts)) for (const f of Object.values(facts)) if (f.variable) assert.ok(tables.includes(`\`${f.variable}\``), f.variable);
});

// A one-variant component, drawn with Semantic and Layout variables from the sample data (findLast skips Brand).
function mock() {
  const figma = filledFigma(), store = { 'github-token': 'good' };
  const alias = (name) => ({ type: 'VARIABLE_ALIAS', id: figma.vars.findLast((v) => v.name === name).id });
  const paint = (name) => [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, boundVariables: { color: alias(name) } }];
  const label = {
    type: 'TEXT', name: 'label', characters: 'New', fills: paint('text/default'), strokes: [], fontSize: 16, lineHeight: { unit: 'PIXELS', value: 24 },
    boundVariables: { fontSize: [alias('size/touch-min')], lineHeight: [alias('gap/items')] },
    fontName: { family: 'Inter', style: 'Regular' }, textAlignHorizontal: 'LEFT', textTruncation: 'DISABLED', layoutSizingHorizontal: 'HUG', layoutSizingVertical: 'HUG',
  };
  const badge = {
    type: 'COMPONENT', id: '1:2', name: 'Badge', description: '', componentPropertyDefinitions: {}, fills: paint('bg/surface'), strokes: [], children: [label],
    topLeftRadius: 4, topRightRadius: 4, bottomRightRadius: 4, bottomLeftRadius: 4, layoutMode: 'HORIZONTAL', paddingLeft: 8, paddingRight: 12, paddingTop: 0, paddingBottom: 0,
    boundVariables: { topLeftRadius: alias('radius/control'), topRightRadius: alias('radius/control'), bottomRightRadius: alias('radius/control'), bottomLeftRadius: alias('radius/control'), paddingLeft: alias('padding/control') },
    layoutSizingHorizontal: 'HUG', layoutSizingVertical: 'HUG', parent: { type: 'PAGE' },
  };
  label.parent = badge;
  Object.assign(figma, { fileKey: 'KEY', currentPage: { selection: [label], components: [badge], findAllWithCriteria() { return this.components; } }, clientStorage: { getAsync: async (k) => store[k] } });
  figma.root.name = 'DS';
  return { figma, badge, label, alias };
}
const SPEC = `# Badge\n\n## Colours\n\`bg/surface\` \`text/default\`\n\n## Size and spacing\n\`radius/control\` \`padding/control\` \`size/touch-min\` \`gap/items\`\n\n## Behaviour\n\n## Accessibility\n\n## React\n\n## Done when`;

async function setup() {
  const m = mock(), posts = [], issues = [], calls = [];
  m.badge.paddingRight = 8; m.badge.boundVariables.paddingRight = m.alias('padding/control');
  const code = makeOutput(await readVariables(m.figma))['css/tokens.css'];
  const gh = { fail: null, dropLabel: false, refuseLabel: false };
  const fetch = async (url, { method, body }) => {
    const path = url.replace('https://api.github.com/repos/me/ds', ''), data = body && JSON.parse(body);
    calls.push(`${method} ${path.split('?')[0]}`);
    const reply = (status, value) => ({ ok: status < 300, status, json: async () => value, text: async () => value });
    if (method !== 'GET' && gh.fail) return reply(gh.fail);
    if (path.startsWith('/contents/')) return reply(200, code);
    if (path === '/labels') return reply(422);
    if (method === 'POST' && path.endsWith('/labels')) { const i = issues.find((x) => x.number === +path.split('/')[2]); if (!gh.refuseLabel) i.labels = data.labels.map((name) => ({ name })); return reply(200, i.labels); }
    if (method === 'GET') return reply(200, issues.filter((i) => i.state === 'open'));
    if (method === 'POST') { const i = { ...data, author_association: 'OWNER', labels: gh.dropLabel ? [] : data.labels.map((name) => ({ name })), number: issues.length + 1, state: 'open', html_url: `https://github.com/me/ds/issues/${issues.length + 1}` }; issues.push(i); return reply(201, i); }
    const i = issues.find((x) => x.number === +path.split('/')[2]); Object.assign(i, data); return reply(200, i);
  };
  const config = { owner: 'me', repo: 'ds', base: 'main', fileKey: 'KEY' }, post = (p) => posts.push(p);
  const handle = createSession({ figma: m.figma, config, post, tab: 'components', features: { components: componentsFlow({ figma: m.figma, fetch, config, post }) } });
  const act = async (type, spec = SPEC) => { await handle({ type, spec }); return posts.at(-1); };
  const writes = () => calls.filter((c) => !c.startsWith('GET')).length;
  return { ...m, issues, gh, act, writes };
}

test('reads paddings that differ, and reports the one without a variable', async () => {
  const { figma, badge, label } = mock();
  assert.equal(findComponent([label]), badge);
  assert.equal(findComponent([label, badge]), null);
  assert.equal(findComponent([{ type: 'FRAME', parent: { type: 'PAGE' } }]), null);
  const component = await readComponent(figma, badge);
  assert.deepEqual(component.variants[0].parts.Component['side padding, right'], { fixed: '12 px', raw: true });
  assert.equal(component.variants[0].parts.label['text size'].variable, 'size/touch-min');
  assert.match(checkComponent(component, SPEC, css).join(), /Raw value 12 px for side padding, right of the component itself\. /);
});

test('check, send, then nothing to send', async () => {
  const { act, issues, writes } = await setup();
  assert.deepEqual(await act('open'), { view: 'component', name: 'Badge' });
  const review = await act('check-component');
  assert.equal(review.view, 'component-review', JSON.stringify(review));
  assert.equal(writes(), 0);
  assert.equal((await act('send-component')).view, 'component-sent');
  assert.deepEqual([issues.length, issues[0].title, issues[0].labels], [1, 'Build Badge', [{ name: 'agent' }]]);
  assert.equal((await act('check-component')).view, 'component-current');
});

test('a changed spec updates the open issue, and a closed one leads to a new issue', async () => {
  const { act, issues } = await setup();
  await act('check-component'); await act('send-component');
  const spec = `${SPEC}\n- [ ] It works.`;
  assert.equal((await act('check-component', spec)).issue.number, 1);
  assert.equal((await act('send-component', spec)).updated, true);
  assert.match(issues[0].body, /It works/);
  issues[0].state = 'closed';
  assert.equal((await act('check-component', spec)).issue, null);
  await act('send-component', spec);
  assert.equal(issues.length, 2);
});

test('a label GitHub left out is added, also on an issue sent before', async () => {
  const { act, issues, gh } = await setup();
  gh.dropLabel = true;
  await act('check-component');
  assert.equal((await act('send-component')).view, 'component-sent');
  assert.deepEqual(issues[0].labels, [{ name: 'agent' }]);
  issues[0].labels = []; // like the first real issue
  assert.equal((await act('check-component')).issue.number, 1);
  assert.equal((await act('send-component')).updated, true);
  assert.deepEqual([issues.length, issues[0].labels.length], [1, 1]);
  issues[0].labels = []; gh.refuseLabel = true;
  await act('check-component');
  assert.match((await act('send-component')).message, /did not add the “agent” label/);
});

test('an issue from someone outside the team is ignored', async () => {
  const { act, issues } = await setup();
  await act('check-component'); await act('send-component');
  issues[0].author_association = 'NONE';
  assert.equal((await act('check-component')).issue, null);
});

test('nothing is sent with problems, after a change, or without a selection', async () => {
  const { figma, badge, act, writes } = await setup();
  assert.equal((await act('send-component')).view, 'component-review');
  badge.description = 'New'; // changed after the review
  assert.match((await act('send-component')).notice, /changed since/);
  assert.equal((await act('check-component', SPEC.replace('## React', ''))).view, 'component-problems');
  figma.currentPage.selection = []; figma.currentPage.components = [];
  assert.deepEqual(await act('send-component'), { view: 'component', name: null });
  assert.equal(writes(), 0);
});

test('the component stays chosen while the spec is clicked and copied', async () => {
  const { figma, badge, act } = await setup();
  const page = figma.currentPage, spec = { type: 'SPEC_BLOCK', id: '1:9', parent: { type: 'PAGE' } }, other = { ...badge, id: '1:3', name: 'Other' };
  page.selection = [spec];
  assert.equal(isComponentWork(page.selection), true);
  assert.equal((await act('open')).name, 'Badge'); // the only component on the page
  page.components = [other, badge];
  assert.equal((await act('open')).name, 'Badge'); // the last one chosen
  assert.equal((await act('check-component')).view, 'component-review');
  page.selection = [other];
  assert.equal((await act('open')).name, 'Other');
  page.selection = [spec]; page.components = [badge, { ...badge, id: '1:4', name: 'Third' }];
  assert.equal((await act('open')).name, null); // two to choose from, so it does not guess
});

test('a token without access to issues is explained', async () => {
  const { act, gh } = await setup();
  await act('check-component');
  gh.fail = 403;
  const m = await act('send-component');
  assert.match(m.message, /Contents and Issues/);
  assert.equal(m.auth, true);
});

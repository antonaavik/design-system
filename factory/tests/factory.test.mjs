// Runs the whole factory with real git repositories, but a pretend GitHub, agents and npm.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { describe } from 'node:test';
import { runAgent, stagePrompt } from '../runtime/agent.mjs';
import { readFactory } from '../runtime/definition.mjs';
import { runJob } from '../runtime/engine.mjs';
import { deliver } from '../runtime/modules/deliver.mjs';
import { prepare, readIssue } from '../runtime/modules/prepare.mjs';
import { verify } from '../runtime/modules/verify.mjs';
import { run as realRun } from '../runtime/shell.mjs';
import { findIssues, look, memory, watch } from '../runtime/watch.mjs';

const modules = { prepare, verify, deliver };
const factory = await readFactory(join(import.meta.dirname, '..'), Object.keys(modules));
const spec = '# Button\n\nStarts an action.\n\n## Done when\n\n- It works.';
const issue = (changes = {}) => ({
  number: 4, state: 'open', title: 'Build Button', labels: [{ name: 'agent' }], author_association: 'OWNER',
  body: `<!-- figma-component: 1:2 -->\nBuild it.\n\n- Folder: \`components/button/\`\n\n<!-- spec:start -->\n${spec}\n<!-- spec:end -->\n\n## Figma details\n`, ...changes,
});
const files = { 'button.tsx': 'export const Button = () => null;\n', 'button.module.css': '.a {}\n', 'button.test.tsx': 'test\n', 'button.stories.tsx': 'story\n' };
const good = Object.fromEntries(Object.entries(files).map(([k, v]) => [`components/button/${k}`, v]));

// Each agent is a list of answers, one for each time it is asked.
async function setup({ build = [{ write: good }], review = [{ result: 'approved' }], npm = [0], theIssue = issue(), pulls = [], branches = [] } = {}) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'factory-')));
  const git = (cwd, ...args) => realRun('git', args, { cwd });
  const origin = join(dir, 'origin.git');
  const seed = join(dir, 'seed');
  await mkdir(seed);
  await git(seed, 'init', '-q', '-b', 'main');
  await writeFile(join(seed, 'package.json'), '{}');
  await writeFile(join(seed, '.gitignore'), 'node_modules/\n');
  await git(seed, 'add', '.');
  await git(seed, '-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-qm', 'Start');
  await git(dir, 'clone', '-q', '--bare', seed, origin);
  const calls = { agents: [], verified: 0, pr: null };

  const run = async (command, args, options = {}) => {
    const ok = (stdout) => ({ code: 0, stdout, stderr: '' });
    if (command === 'gh') {
      if (args[0] === 'api') return ok(JSON.stringify(args[1].includes('/issues/') ? theIssue : branches.map((b) => ({ ref: `refs/heads/${b}` }))));
      if (args[1] === 'list') return ok(JSON.stringify(pulls));
      if (args[1] === 'clone') {
        await git(dir, 'clone', '-q', origin, args[3]);
        await git(args[3], 'config', 'user.name', 'T');
        await git(args[3], 'config', 'user.email', 't@example.com');
        return ok('');
      }
      calls.pr = { args, body: options.input };
      return ok('https://github.com/x/y/pull/9\n');
    }
    if (command === 'npm') {
      if (args[0] === 'ci') { await mkdir(join(options.cwd, 'node_modules')); await writeFile(join(options.cwd, 'node_modules/tool.js'), 'clean'); return ok(''); }
      assert.equal(await readFile(join(options.cwd, 'node_modules/tool.js'), 'utf8'), 'clean', 'the checks must not run code the agent changed');
      const code = npm[calls.verified++] ?? 0;
      return { code, stdout: code ? '✓ typecheck (1s)\n✗ lint:css (1s)\n\n--- lint:css ---\nraw colour' : '', stderr: '' };
    }
    return realRun(command, args, options);
  };
  const answers = { build: [...build], review: [...review] };
  const agent = async ({ stage, job: j, problems, notes, session }) => {
    const a = answers[stage.name].shift() ?? answers[stage.name].last;
    assert.ok(a, `${stage.name} was asked too often`);
    calls.agents.push({ stage: stage.name, problems, notes, session });
    for (const [file, text] of Object.entries(a.write ?? {})) { await mkdir(join(j.work, file, '..'), { recursive: true }); await writeFile(join(j.work, file), text); }
    return { result: a.result ?? 'done', summary: a.summary ?? 'Built it.', notes: a.notes ?? [], session: `${stage.name}-session` };
  };
  const job = { issue: 4, dir: join(dir, 'run') };
  await mkdir(job.dir);
  const go = () => runJob({ factory, modules, runAgent: agent, run, job });
  const sent = async () => (await git(origin, 'ls-tree', '-r', '--name-only', 'agent/issue-4-button')).stdout.trim().split('\n');
  return { go, calls, job, sent, git, origin };
}

test('turns an issue into a pull request', async () => {
  const f = await setup({ build: [{ write: good, notes: ['From the builder'] }], review: [{ result: 'approved', notes: ['Compare the ring. Thanks @someone'] }] });
  assert.equal((await f.go()).finished, true);
  assert.deepEqual(await f.sent(), ['.gitignore', 'components/button/button.module.css', 'components/button/button.stories.tsx', 'components/button/button.test.tsx', 'components/button/button.tsx', 'components/button/spec.md', 'package.json']);
  assert.equal((await f.git(f.origin, 'show', 'agent/issue-4-button:components/button/spec.md')).stdout, `${spec}\n`);
  assert.equal(f.job.url, 'https://github.com/x/y/pull/9');
  assert.match(f.calls.pr.body, /^Closes #4\n/);
  assert.deepEqual(f.calls.agents[1].notes, ['From the builder']);
  assert.match(f.calls.pr.body, /Compare the ring/);
  assert.doesNotMatch(f.calls.pr.body, /From the builder/);
  assert.doesNotMatch(f.calls.pr.body, /@someone/);
});

test('sends failed checks and review problems back to the same builder', async () => {
  const f = await setup({ build: [{ write: good }, {}, {}], npm: [1, 0, 0], review: [{ result: 'changes', notes: ['The ring is missing.'] }, { result: 'approved' }] });
  assert.equal((await f.go()).finished, true);
  assert.deepEqual(f.calls.agents.map((a) => a.stage), ['build', 'build', 'review', 'build', 'review']);
  const [first, second, review, third, lastReview] = f.calls.agents;
  assert.equal(first.session, undefined);
  assert.equal(second.session, 'build-session');
  assert.match(second.problems[0], /raw colour/);
  assert.deepEqual(third.problems, ['The ring is missing.']);
  assert.equal(review.session ?? lastReview.session, undefined);
});

test('stops after the last round without sending anything', async () => {
  const f = await setup({ build: [{ write: good }, {}, {}, {}], npm: [1, 1, 1, 1] });
  const out = await f.go();
  assert.equal(out.finished, false);
  assert.match(out.reason, /4 rounds/);
  assert.equal(f.calls.pr, null);
});

test('stops when the builder has a question', async () => {
  const f = await setup({ build: [{ result: 'question', summary: 'The spec and Figma disagree.', notes: ['Which padding?'] }] });
  const out = await f.go();
  assert.equal(out.finished, false);
  assert.deepEqual(out.problems, ['Which padding?']);
  assert.equal(f.calls.verified, 0);
});

const bad = {
  'a file outside the component': [{ 'vitest.config.ts': 'x' }, /vitest\.config\.ts: only/],
  'a changed spec': [{ 'components/button/spec.md': 'x' }, /spec\.md must stay/],
  'another kind of file': [{ 'components/button/package.json': '{}' }, /package\.json: only/],
  'a switched off lint rule': [{ 'components/button/button.tsx': '/* eslint-disable */\n' }, /switches off a check/],
  'a skipped test': [{ 'components/button/button.test.tsx': "test.skip('a', () => {});\n" }, /switches off a check/],
  'a switched off accessibility check': [{ 'components/button/button.stories.tsx': "parameters: { a11y: { test: 'off' } }\n" }, /switches off a check/],
};
for (const [name, [write, message]] of Object.entries(bad)) {
  test(`does not run or send ${name}`, async () => {
    const f = await setup({ build: [{ write: { ...good, ...write } }, { result: 'question' }] });
    await f.go();
    assert.match(f.calls.agents[1].problems.join('\n'), message);
    assert.equal(f.calls.verified, 0);
  });
}

test('the checks never see packages the agent changed', async () => {
  const f = await setup({ build: [{ write: { ...good, 'node_modules/tool.js': 'changed' } }] });
  assert.equal((await f.go()).finished, true);
  assert.ok(!(await f.sent()).some((x) => x.includes('node_modules')));
});

test('says which file is missing', async () => {
  const { 'components/button/button.test.tsx': _, ...rest } = good;
  const f = await setup({ build: [{ write: rest }, { result: 'question' }] });
  await f.go();
  assert.match(f.calls.agents[1].problems[0], /button\.test\.tsx is missing/);
});

test('takes only open issues from Send to Code, written by the team', () => {
  assert.equal(readIssue(issue()).branch, 'agent/issue-4-button');
  assert.equal(readIssue(issue({ body: issue().body.replace(/\n/g, '\r\n') })).spec, `${spec}\n`);
  assert.throws(() => readIssue(issue({ state: 'closed' })), /closed/);
  assert.throws(() => readIssue(issue({ labels: [] })), /label/);
  assert.throws(() => readIssue(issue({ author_association: 'NONE' })), /team/);
  assert.throws(() => readIssue(issue({ body: 'Please build this' })), /Send to Code/);
  assert.throws(() => readIssue(issue({ body: issue().body.replace('components/button/', '../../button/') })), /Send to Code/);
});

test('does not start twice for one issue', async () => {
  await assert.rejects((await setup({ pulls: [{ url: 'https://github.com/x/y/pull/3' }] })).go(), /pull\/3/);
  await assert.rejects((await setup({ branches: ['agent/issue-4-button'] })).go(), /already on GitHub/);
});

test('gives agents only file tools, and the reviewer no way to change files', async () => {
  const seen = [];
  const run = async (_, args, options) => { seen.push({ args, options }); return { stdout: JSON.stringify({ structured_output: { result: seen.length === 1 ? 'done' : 'approved', summary: '', notes: [] }, session_id: 's' }), stderr: '' }; };
  const job = { ...readIssue(issue()), work: '/work' };
  for (const stage of [factory.stages.build, factory.stages.review]) await runAgent({ run, stage, job, problems: [] });
  const tools = seen.map((s) => s.args[s.args.indexOf('--tools') + 1]);
  assert.deepEqual(tools, ['Read,Edit,Write,Glob,Grep', 'Read,Glob,Grep']);
  for (const s of seen) { assert.ok(s.args.includes('--restricted') && s.args.includes('--strict-mcp-config')); assert.equal(s.options.cwd, '/work'); assert.match(s.options.input, /Starts an action/); }
  assert.doesNotMatch(stagePrompt({ ...factory.stages.build, session: 's' }, job, ['Fix the ring']), /Starts an action/);
});

test('programs do not get tokens from the terminal', async () => {
  process.env.GH_TOKEN = 'secret-value';
  const { stdout } = await realRun(process.execPath, ['-e', 'console.log(JSON.stringify(process.env))']);
  delete process.env.GH_TOKEN;
  assert.doesNotMatch(stdout, /secret-value/);
});

describe('waiting for issues', () => {
  const start = async (issues) => {
    const file = join(await mkdtemp(join(tmpdir(), 'factory-')), 'home/seen.json');
    const f = { issues, built: [], said: [], file };
    f.options = { find: async () => f.issues, check: readIssue, seen: memory(file), build: async (n) => { f.built.push(n); }, say: (s) => f.said.push(s) };
    return f;
  };

  test('builds each issue once, oldest first, also after a restart', async () => {
    const f = await start([issue({ number: 6 }), issue({ number: 7 })]);
    assert.deepEqual([await look(f.options), await look(f.options), await look(f.options)], [true, true, false]);
    assert.equal(await look({ ...f.options, seen: memory(f.file) }), false);
    assert.deepEqual(f.built, [6, 7]);
  });

  test('builds an issue again when it was sent again with changes', async () => {
    const f = await start([issue({ number: 6 })]);
    await look(f.options);
    f.issues = [issue({ number: 6, body: issue().body.replace('It works', 'It works well') })];
    await look(f.options);
    assert.deepEqual(f.built, [6, 6]);
  });

  test('starts again if it was interrupted', async () => {
    const f = await start([issue({ number: 6 })]);
    await assert.rejects(look({ ...f.options, build: async () => { throw new Error('interrupted'); } }));
    assert.equal(await look(f.options), true);
  });

  test('skips an issue from a stranger and says so once', async () => {
    const f = await start([issue({ number: 6, author_association: 'NONE' }), issue({ number: 7 })]);
    await look(f.options);
    await look(f.options);
    assert.deepEqual(f.built, [7]);
    assert.equal(f.said.filter((s) => /team/.test(s)).length, 1);
  });

  test('keeps waiting when GitHub does not answer', async () => {
    const f = await start([]);
    let looks = 0;
    const find = async () => { if (++looks < 3) throw new Error('no network'); return []; };
    const wait = async () => { if (looks === 4) throw new Error('end of test'); };
    await assert.rejects(watch({ ...f.options, find, seconds: 60, wait }), /end of test/);
    assert.deepEqual(f.said, ['Could not look for issues, trying again: no network', 'GitHub answers again.']);
  });

  test('asks GitHub for open issues with the label, without pull requests', async () => {
    let args;
    const run = async (_, a) => { args = a; return { stdout: JSON.stringify([{ number: 1, pull_request: {} }, { number: 2 }]) }; };
    assert.deepEqual((await findIssues({ run, repository: { owner: 'x', name: 'y' }, label: factory.watch.label })).map((i) => i.number), [2]);
    assert.ok(args.includes('labels=agent') && args.includes('state=open') && args.includes('GET'));
  });
});

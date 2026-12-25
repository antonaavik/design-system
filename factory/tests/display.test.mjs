import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { plainDisplay, tracker } from '../runtime/display/display.mjs';
import { draw } from '../runtime/display/draw.mjs';
import { readFactory } from '../runtime/definition.mjs';

const factory = await readFactory(join(import.meta.dirname, '..'), ['prepare', 'verify', 'deliver']);
const picture = (state, options = {}) => draw(state, { width: 80, now: 65_000, frame: 3, colour: false, ...options });
const states = (t) => t.state.stages.map((s) => s.state);

function working() {
  let time = 0;
  const t = tracker(factory, () => time);
  t.start(6, 'Build Button');
  const step = (stage, next, summary = 'ok', round) => { t.report({ stage, state: 'start', round }); time += 10_000; t.report({ stage, state: 'end', result: 'x', summary, next }); };
  return { t, step };
}

test('follows a run, also when work is sent back', () => {
  const { t, step } = working();
  step('prepare', 'build');
  step('build', 'verify', 'ok', 1);
  step('verify', 'build', 'lint failed');
  t.report({ stage: 'build', state: 'start', round: 2 });
  assert.deepEqual(states(t), ['good', 'active', 'back', 'waiting', 'waiting']);
  const text = picture(t.state).join('\n');
  for (const part of ['PREPARE', 'DELIVER', 'Issue 6  Build Button', 'Round 2 of 4', '1:05', 'lint failed', '[■]']) assert.ok(text.includes(part), part);
});

test('shows the result and is empty again for the next issue', () => {
  const { t, step } = working();
  step('deliver', 'end');
  t.finish('https://github.com/x/y/pull/9');
  assert.equal(states(t).at(-1), 'good');
  t.idle();
  assert.deepEqual(new Set(states(t)), new Set(['waiting']));
  assert.match(picture(t.state).join('\n'), /Waiting for an issue[\s\S]*pull\/9/);
});

test('marks the stage where a run stopped', () => {
  const { t, step } = working();
  step('build', undefined);
  assert.equal(states(t)[1], 'bad');
  t.report({ stage: 'verify', state: 'start' });
  t.finish();
  assert.equal(states(t)[2], 'bad');
});

test('no line is wider or the picture higher than the terminal', () => {
  const { t, step } = working();
  for (let i = 0; i < 9; i++) step('build', 'verify', 'A very long summary. '.repeat(20), i + 1);
  for (const width of [30, 45, 61, 62, 80, 200]) for (let frame = 0; frame < 13; frame++) {
    for (const line of picture(t.state, { width, frame })) assert.ok([...line].length < width, `${width}: ${line}`);
  }
  assert.ok(picture(t.state, { height: 24 }).length <= 24);
});

test('text from an issue or agent cannot control the terminal', () => {
  const { t, step } = working();
  step('build', 'verify', 'a\u001b[2Jb\u0007\nc');
  t.state.job.title = '\u001b]0;x\u0007Title';
  assert.doesNotMatch(picture(t.state).join(''), /[\u0000-\u001f]/);
});

test('prints plain lines when there is no terminal', () => {
  const lines = [];
  const d = plainDisplay(factory, { write: (l) => lines.push(l), now: () => 0 });
  d.start(6, 'Build Button');
  d.report({ stage: 'build', state: 'start', round: 2 });
  d.report({ stage: 'build', state: 'end', result: 'done', summary: 'Built it' });
  assert.deepEqual(lines, ['\nIssue 6: Build Button', ' 0:00  build, round 2...', '       done: Built it']);
});

// npm run factory                     waits for new issues and builds them
// npm run factory -- <issue number>   builds one issue now
// npm run factory -- --demo           shows how it looks, without agents or GitHub
// Add --plain for simple lines instead of the picture.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { buildIssue } from './build-issue.mjs';
import { readFactory } from './definition.mjs';
import { demo } from './display/demo.mjs';
import { createDisplay } from './display/display.mjs';
import { deliver } from './modules/deliver.mjs';
import { prepare, readIssue } from './modules/prepare.mjs';
import { verify } from './modules/verify.mjs';
import { run } from './shell.mjs';
import { findIssues, memory, watch } from './watch.mjs';

const args = process.argv.slice(2);
const given = args.find((a) => !a.startsWith('--'));
if (args.some((a) => a.startsWith('--') ? !['--demo', '--plain'].includes(a) : a !== given || !/^[1-9]\d*$/.test(a))) {
  console.error('Use "npm run factory" to wait for new issues, or add a number to build one: npm run factory -- 4');
  process.exit(2);
}

const modules = { prepare, verify, deliver };
const home = join(homedir(), '.design-system-factory');
let display;
try {
  const factory = await readFactory(join(import.meta.dirname, '..'), Object.keys(modules));
  display = createDisplay(factory, { plain: args.includes('--plain') });
  const { say, idle } = display;
  const build = (issue, title) => buildIssue({ issue, title, factory, modules, home, display });
  if (args.includes('--demo')) await demo(display);
  else if (given) {
    if (!(await build(Number(given)))) process.exitCode = 1;
  } else {
    const { repository, watch: { label, seconds } } = factory;
    await watch({ seconds, wait, say, idle, build, check: readIssue, seen: memory(join(home, 'seen.json')), find: () => findIssues({ run, repository, label }) });
  }
  display.close();
} catch (e) {
  display?.close();
  console.error(`Stopped: ${e.message}`);
  process.exitCode = 1;
}

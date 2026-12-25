// npm run factory                     waits for new issues and builds them
// npm run factory -- <issue number>   builds one issue now
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { buildIssue } from './build-issue.mjs';
import { readFactory } from './definition.mjs';
import { deliver } from './modules/deliver.mjs';
import { prepare, readIssue } from './modules/prepare.mjs';
import { verify } from './modules/verify.mjs';
import { run } from './shell.mjs';
import { findIssues, memory, watch } from './watch.mjs';

const [given] = process.argv.slice(2);
if (given !== undefined && !/^[1-9]\d*$/.test(given)) {
  console.error('Use "npm run factory" to wait for new issues, or add a number to build one: npm run factory -- 4');
  process.exit(2);
}

const modules = { prepare, verify, deliver };
const home = join(homedir(), '.design-system-factory');
const say = console.log;
try {
  const factory = await readFactory(join(import.meta.dirname, '..'), Object.keys(modules));
  const build = (issue) => buildIssue({ issue, factory, modules, home, say });
  if (given) {
    if (!(await build(Number(given)))) process.exitCode = 1;
  } else {
    const { repository, watch: { label, seconds } } = factory;
    say(`Waiting for new issues with the "${label}" label in ${repository.owner}/${repository.name}. Looks every ${seconds} seconds. Press Ctrl+C to stop.`);
    await watch({ seconds, wait, say, build, check: readIssue, seen: memory(join(home, 'seen.json')), find: () => findIssues({ run, repository, label }) });
  }
} catch (e) {
  console.error(`Stopped: ${e.message}`);
  process.exitCode = 1;
}

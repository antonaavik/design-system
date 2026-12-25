// Runs every check and shows the output of those that fail. You, the agent and GitHub use the same command.
//   npm run verify                all checks
//   npm run verify components     only the checks for one feature
import { spawn } from 'node:child_process';

const checks = {
  variables: ['check:tokens', 'test:variables'],
  plugin: ['test:plugin', 'build:plugin'],
  skill: ['test:skill'],
  factory: ['test:factory'],
  components: ['typecheck', 'lint:js', 'lint:css', 'test:lint', 'test:components', 'build:storybook'],
};

const only = process.argv.slice(2);
const unknown = only.filter((name) => !checks[name]);
if (unknown.length) {
  console.error(`Unknown: ${unknown.join(', ')}. Use ${Object.keys(checks).join(', ')}.`);
  process.exit(2);
}

const run = (script) =>
  new Promise((resolve) => {
    const start = Date.now();
    let output = '';
    const child = spawn('npm', ['run', '--silent', script], { env: { ...process.env, CI: 'true' } });
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('error', (e) => resolve({ script, ok: false, output: String(e) }));
    child.on('close', (code) => {
      console.log(`${code === 0 ? '✓' : '✗'} ${script} (${((Date.now() - start) / 1000).toFixed(1)}s)`);
      resolve({ script, ok: code === 0, output });
    });
  });

const queue = (only.length ? only : Object.keys(checks)).flatMap((name) => checks[name]);
const results = [];
// The browser tests are timing-sensitive, so they do not share the computer with the other checks.
const alone = queue.filter((s) => s === 'test:components');
results.push(...(await Promise.all(queue.filter((s) => !alone.includes(s)).map(run))));
for (const script of alone) results.push(await run(script));

const failed = results.filter((r) => !r.ok);
for (const { script, output } of failed) console.log(`\n--- ${script} ---\n${output.trim()}`);
console.log(failed.length ? `\n${failed.length} of ${results.length} checks failed.` : `\nAll ${results.length} checks passed.`);
process.exit(failed.length ? 1 : 0);

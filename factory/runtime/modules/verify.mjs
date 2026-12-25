// Checks what the agent changed before running any of it, then runs the same checks as a person would.
import { cp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

const OFF = /eslint-disable|stylelint-disable|@ts-(ignore|expect-error|nocheck)|\.(skip|only|todo|fails|skipIf|runIf)\b|['"]!test['"]|\ba11y\s*:/;

async function changedFiles(run, copy) {
  const { stdout } = await run('git', ['status', '--porcelain', '-z', '--untracked-files=all', '--no-renames'], { cwd: copy });
  return stdout.split('\0').filter(Boolean).map((line) => line.slice(3));
}

export async function checkFiles({ run, job, copy }) {
  const base = `components/${job.folder}/`;
  const allowed = new RegExp(`^${base}[\\w.-]+\\.(tsx?|css)$`);
  const problems = [];
  const read = (file) => readFile(join(copy, file), 'utf8').catch(() => null);
  if ((await read(`${base}spec.md`)) !== job.spec) problems.push(`${base}spec.md must stay exactly as it was. Undo your change.`);
  for (const file of await changedFiles(run, copy)) {
    if (file === `${base}spec.md`) continue;
    if (!allowed.test(file)) { problems.push(`${file}: only .tsx, .ts and .css files in ${base} may change. Undo this change.`); continue; }
    const off = (await read(file))?.match(OFF);
    if (off) problems.push(`${file} switches off a check ("${off[0]}"). Remove that and fix the cause.`);
  }
  for (const end of ['.tsx', '.module.css', '.test.tsx', '.stories.tsx']) if ((await read(`${base}${job.folder}${end}`)) === null) problems.push(`${base}${job.folder}${end} is missing.`);
  return problems;
}

// Moves only the component's files, so nothing else the agent changed can run on this computer or reach GitHub.
async function moveComponent({ run, job }) {
  const folder = join('components', job.folder);
  const { stdout } = await run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', folder], { cwd: job.work });
  await rm(join(job.repo, folder), { recursive: true, force: true });
  for (const file of new Set(stdout.split('\0').filter(Boolean))) await cp(join(job.work, file), join(job.repo, file)).catch((e) => { if (e.code !== 'ENOENT') throw e; });
}

export async function verify({ run, job }) {
  const problems = await checkFiles({ run, job, copy: job.work });
  if (problems.length) return { result: 'failed', summary: problems[0], problems };
  await moveComponent({ run, job });
  const { code, stdout } = await run('npm', ['run', '--silent', 'verify'], { cwd: job.repo, allowFailure: true });
  if (code === 0) return { result: 'passed', summary: 'All checks passed.' };
  const output = stdout.replace(/\u001b\[[0-9;]*m/g, '').replaceAll(`${job.repo}/`, '');
  return { result: 'failed', summary: (output.match(/^✗ .*$/gm) ?? ['npm run verify failed']).join(', '), problems: [`npm run verify failed:\n\n${output.slice(0, 20_000)}`] };
}

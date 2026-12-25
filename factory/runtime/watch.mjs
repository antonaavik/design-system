// Waits for new issues and builds them one at a time. An issue is built once, and again only if its text changes.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const hash = (text) => createHash('sha256').update(text ?? '').digest('hex').slice(0, 16);

// Remembers which issues were built, also after a restart, so a failed one does not use up the Claude plan again and again.
export function memory(file) {
  const read = async () => JSON.parse(await readFile(file, 'utf8').catch((e) => { if (e.code === 'ENOENT') return '{}'; throw e; }));
  return {
    has: async (issue) => (await read())[issue.number] === hash(issue.body),
    add: async (issue) => {
      const seen = { ...(await read()), [issue.number]: hash(issue.body) };
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(seen, null, 2));
    },
  };
}

export async function findIssues({ run, repository, label }) {
  const { stdout } = await run('gh', ['api', '--method', 'GET', `repos/${repository.owner}/${repository.name}/issues`, '-f', 'state=open', '-f', `labels=${label}`, '-f', 'sort=created', '-f', 'direction=asc', '-f', 'per_page=100'], { minutes: 1 });
  return JSON.parse(stdout).filter((i) => !i.pull_request);
}

// Looks once and builds the first new issue. Returns true if there was one, so the next is looked for at once.
export async function look({ find, check, seen, build, say }) {
  for (const issue of await find()) {
    if (await seen.has(issue)) continue;
    try { check(issue); } catch (e) { say(`Skipped: ${e.message}`); await seen.add(issue); continue; }
    say(`\nIssue ${issue.number}: ${issue.title}`);
    await build(issue.number);
    await seen.add(issue); // after the build, so one stopped with Ctrl+C starts again next time
    return true;
  }
  return false;
}

export async function watch({ seconds, wait, say, ...rest }) {
  let trouble = '';
  for (;;) {
    let found = false;
    try {
      found = await look({ say, ...rest });
      if (trouble) say('GitHub answers again.');
      trouble = '';
    } catch (e) {
      if (e.message !== trouble) say(`Could not look for issues, trying again: ${e.message}`);
      trouble = e.message;
    }
    if (found) say('\nWaiting for the next issue...');
    else await wait(seconds * 1000);
  }
}

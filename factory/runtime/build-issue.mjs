// Builds the component from one issue and says what happens. Returns true if there is a pull request.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runAgent } from './agent.mjs';
import { runJob } from './engine.mjs';
import { run } from './shell.mjs';

export async function buildIssue({ issue, title, factory, modules, home, display }) {
  const started = new Date();
  const job = { issue, dir: join(home, `issue-${issue}`, started.toISOString().slice(0, 19).replace(/:/g, '')) };
  const report = (e) => display.report({ ...e, title: job.title });
  const end = (text, url) => { display.finish(url); display.say(text); return Boolean(url); };
  const where = () => (job.work ? `\n\nThe work is in ${job.work}` : '');
  display.start(issue, title);
  try {
    await mkdir(job.dir, { recursive: true });
    const { finished, reason, problems, log } = await runJob({ factory, modules, runAgent, run, job, report });
    await writeFile(join(job.dir, 'log.json'), JSON.stringify(log, null, 2));
    if (!finished) {
      return end(`\nStopped, nothing was sent to GitHub.\n${reason}\n${problems.map((p) => `- ${p}`).join('\n')}${where()}`);
    }
    for (const copy of [job.repo, job.work]) await rm(copy, { recursive: true, force: true }); // it is all in the pull request now
    return end(`\nReady for your review: ${job.url}`, job.url);
  } catch (e) {
    return end(`\nStopped: ${e.message}${where()}\n\nTo try again: npm run factory -- ${issue}`);
  }
}

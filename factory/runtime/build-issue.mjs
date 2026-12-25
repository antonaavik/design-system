// Builds the component from one issue and says what happens. Returns true if there is a pull request.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runAgent } from './agent.mjs';
import { runJob } from './engine.mjs';
import { run } from './shell.mjs';

export async function buildIssue({ issue, factory, modules, home, say }) {
  const started = new Date();
  const job = { issue, dir: join(home, `issue-${issue}`, started.toISOString().slice(0, 19).replace(/:/g, '')) };
  const time = () => `${String(Math.floor((Date.now() - started) / 60_000)).padStart(2)}m`;
  const report = (e) => say(e.state === 'start' ? `${time()}  ${e.stage}${e.round > 1 ? `, round ${e.round}` : ''}...` : `     ${e.result}: ${e.summary.replace(/\s+/g, ' ')}`);
  const where = () => (job.work ? `\n\nThe work is in ${job.work}` : '');
  try {
    await mkdir(job.dir, { recursive: true });
    const { finished, reason, problems, log } = await runJob({ factory, modules, runAgent, run, job, report });
    await writeFile(join(job.dir, 'log.json'), JSON.stringify(log, null, 2));
    if (!finished) {
      say(`\nStopped, nothing was sent to GitHub.\n${reason}\n${problems.map((p) => `- ${p}`).join('\n')}${where()}`);
      return false;
    }
    for (const copy of [job.repo, job.work]) await rm(copy, { recursive: true, force: true }); // it is all in the pull request now
    say(`\nReady for your review: ${job.url}`);
    return true;
  } catch (e) {
    say(`\nStopped: ${e.message}${where()}\n\nTo try again: npm run factory -- ${issue}`);
    return false;
  }
}

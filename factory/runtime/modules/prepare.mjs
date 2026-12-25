// Checks the issue, makes two fresh copies of the repository and copies the spec into spec.md.
// The agents work in one. The other stays clean: only the component's files move there, to be checked and sent.
import { cp, mkdir, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';

const TEAM = ['OWNER', 'MEMBER', 'COLLABORATOR'];

// The parts of the issue that Send to Code writes. See figma-plugin/src/components/issue-text.mjs.
export function readIssue(issue) {
  const body = (issue.body ?? '').replace(/\r\n/g, '\n');
  if (issue.pull_request) throw new Error(`${issue.number} is a pull request, not an issue.`);
  if (issue.state !== 'open') throw new Error(`Issue ${issue.number} is closed.`);
  if (!issue.labels.some((l) => l.name === 'agent')) throw new Error(`Issue ${issue.number} does not have the "agent" label.`);
  // Anyone can open an issue in a public repository.
  if (!TEAM.includes(issue.author_association)) throw new Error(`Issue ${issue.number} was not written by someone on the team.`);
  const folder = body.match(/^- Folder: `components\/([a-z][a-z0-9-]*)\/`$/m)?.[1];
  const spec = body.match(/<!-- spec:start -->\n([\s\S]*?)\n<!-- spec:end -->/)?.[1];
  if (!body.startsWith('<!-- figma-component: ') || !folder || !spec) throw new Error(`Issue ${issue.number} was not made by Send to Code. Send the component from Figma again.`);
  return { issue: issue.number, title: issue.title, body, folder, spec: `${spec}\n`, branch: `agent/issue-${issue.number}-${folder}` };
}

export async function prepare({ run, job, repository }) {
  const name = `${repository.owner}/${repository.name}`;
  const issue = JSON.parse((await run('gh', ['api', `repos/${name}/issues/${job.issue}`])).stdout);
  Object.assign(job, readIssue(issue));

  const open = JSON.parse((await run('gh', ['pr', 'list', '--repo', name, '--head', job.branch, '--state', 'open', '--json', 'url'])).stdout);
  if (open.length) throw new Error(`There is already an open pull request for this issue: ${open[0].url}`);
  const branch = (await run('gh', ['api', `repos/${name}/git/matching-refs/heads/${job.branch}`])).stdout;
  if (JSON.parse(branch).some((r) => r.ref === `refs/heads/${job.branch}`)) throw new Error(`The branch ${job.branch} is already on GitHub, from an earlier run. Delete it there to build the component again.`);

  job.repo = join(job.dir, 'repo');
  await run('gh', ['repo', 'clone', name, job.repo, '--', '--quiet']);
  await run('git', ['switch', '--quiet', '-c', job.branch], { cwd: job.repo });
  await run('npm', ['ci', '--no-audit', '--no-fund', '--prefer-offline'], { cwd: job.repo });
  job.work = join(job.dir, 'work');
  await cp(job.repo, job.work, { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE });
  await mkdir(join(job.work, 'components', job.folder), { recursive: true });
  await writeFile(join(job.work, 'components', job.folder, 'spec.md'), job.spec);
  return { result: 'ready', summary: job.title };
}

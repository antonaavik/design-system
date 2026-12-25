// Commits the component to its own branch and opens a pull request. Never merges.
import { checkFiles } from './verify.mjs';

// GitHub notifies a person for every @name, so names in the agents' text are broken up.
const plain = (text) => text.replace(/@(?=\w)/g, '@\u200b');
const bullets = (items, none) => (items.length ? items.map((i) => `- ${plain(i).replace(/\s+/g, ' ')}`).join('\n') : none);

export function pullRequestBody({ job, log }) {
  const last = (stage) => log.findLast((l) => l.stage === stage);
  return `Closes #${job.issue}

${plain(last('build').summary)}

## Check before merging

${bullets(last('review').notes, 'The review agent listed nothing.')}

## How it was made

- Built by the local factory, in ${log.filter((l) => l.stage === 'build').length} round(s).
- \`npm run verify\` passed, including the browser tests.
- A second agent compared it with the issue: ${plain(last('review').summary)}
- \`spec.md\` was copied from the issue by a script.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
`;
}

export async function deliver({ run, job, repository, log }) {
  const problems = await checkFiles({ run, job, copy: job.repo });
  if (problems.length) throw new Error(problems.join('\n'));
  const git = (...args) => run('git', args, { cwd: job.repo });
  await git('add', '--', `components/${job.folder}`);
  await git('commit', '--quiet', '-m', `${job.title}\n\nBuilt from issue ${job.issue}.\n\nCo-Authored-By: Claude <noreply@anthropic.com>`);
  await git('push', '--quiet', 'origin', job.branch);
  const { stdout } = await run('gh', ['pr', 'create', '--repo', `${repository.owner}/${repository.name}`, '--head', job.branch, '--base', 'main', '--title', job.title, '--body-file', '-'], { cwd: job.repo, input: pullRequestBody({ job, log }) });
  job.url = stdout.trim();
  return { result: 'delivered', summary: job.url };
}

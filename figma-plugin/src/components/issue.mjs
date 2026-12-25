// Creates or updates the GitHub issue for a component.
import { githubApi } from '../shared/github-api.mjs';
import { marker } from './issue-text.mjs';

const LABEL = 'agent';
const TEAM = ['OWNER', 'MEMBER', 'COLLABORATOR'];

export function componentIssue({ fetch, token, owner, repo, base }) {
  const call = githubApi({ fetch, token, owner, repo, needs: 'Contents and Issues' });
  const labelled = (i) => i.labels.some((l) => l.name === LABEL);
  const brief = (i) => ({ number: i.number, url: i.html_url, title: i.title, body: i.body ?? '', labelled: labelled(i) });

  // GitHub can create an issue without its label and give no error, so this looks at the answer.
  async function withLabel(issue) {
    if (labelled(issue)) return brief(issue);
    const labels = await call('POST', `/issues/${issue.number}/labels`, { labels: [LABEL] });
    if (!labelled({ labels })) throw new Error(`Issue ${issue.number} was sent, but GitHub did not add the “${LABEL}” label. Add it on GitHub.`);
    return { ...brief(issue), labelled: true };
  }

  return {
    css: () => call('GET', `/contents/css/tokens.css?ref=${base}`, null, 'application/vnd.github.raw+json'),

    // The open issue for this component, if there is one. In a public repository anyone can open an issue, so only the team's count.
    async find(id) {
      for (let page = 1; ; page++) {
        const issues = await call('GET', `/issues?state=open&per_page=100&page=${page}`);
        const found = issues.find((i) => !i.pull_request && TEAM.includes(i.author_association) && i.body?.startsWith(marker(id)));
        if (found) return brief(found);
        if (issues.length < 100) return null;
      }
    },

    async send({ existing, title, body }) {
      await call('POST', '/labels', { name: LABEL, color: '5319e7', description: 'For the agent to build' }).catch(() => {}); // usually exists already
      return withLabel(existing
        ? await call('PATCH', `/issues/${existing.number}`, { title, body })
        : await call('POST', '/issues', { title, body, labels: [LABEL] }));
    },
  };
}

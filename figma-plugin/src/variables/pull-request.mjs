// Reads and sends variables through a pull request. Never force-pushes, and only writes to its own branches.
import { githubApi } from '../shared/github-api.mjs';
import { isOutput } from '../../../variables/output.mjs';

const BRANCH = 'figma/variables-';
const TITLE = 'Update design tokens from Figma';

export function variablesPullRequest({ fetch, token, owner, repo, base }) {
  const call = githubApi({ fetch, token, owner, repo, needs: 'Contents and Pull requests' });
  const headOf = async (branch) => (await call('GET', `/git/ref/heads/${branch}`)).object.sha;

  async function readFiles(commit) {
    const { tree, truncated } = await call('GET', `/git/trees/${commit}?recursive=1`);
    if (truncated) throw new Error('The repository is too large to read in one go.');
    const blobs = tree.filter((f) => f.type === 'blob' && isOutput(f.path));
    const texts = await Promise.all(blobs.map((f) => call('GET', `/git/blobs/${f.sha}`, null, 'application/vnd.github.raw+json')));
    return Object.fromEntries(blobs.map((f, i) => [f.path, texts[i]]));
  }

  return {
    // What is on the main branch, and in the open token PR if there is one.
    async state() {
      const [baseSha, pulls] = await Promise.all([headOf(base), call('GET', `/pulls?state=open&base=${base}&per_page=100`)]);
      const open = pulls.find((p) => p.head.ref.startsWith(BRANCH) && p.head.repo?.full_name.toLowerCase() === `${owner}/${repo}`.toLowerCase());
      const pr = open ? { number: open.number, url: open.html_url, branch: open.head.ref, sha: open.head.sha } : null;
      const [baseFiles, prFiles] = await Promise.all([readFiles(baseSha), pr ? readFiles(pr.sha) : null]);
      return { baseSha, baseFiles, pr, prFiles };
    },

    // Adds one commit, on the open PR or on a new branch with a new PR.
    async send({ files, body, state, now = new Date() }) {
      const { pr } = state;
      const parent = pr ? pr.sha : state.baseSha;
      const existing = pr ? state.prFiles : state.baseFiles;
      const tree = [
        ...Object.entries(files).filter(([path, text]) => existing[path] !== text)
          .map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })),
        ...Object.keys(existing).filter((path) => !(path in files))
          .map((path) => ({ path, mode: '100644', type: 'blob', sha: null })),
      ];
      const parentCommit = await call('GET', `/git/commits/${parent}`);
      const newTree = await call('POST', '/git/trees', { base_tree: parentCommit.tree.sha, tree });
      const commit = await call('POST', '/git/commits', { message: TITLE, tree: newTree.sha, parents: [parent] });

      if (pr) {
        await call('PATCH', `/git/refs/heads/${pr.branch}`, { sha: commit.sha, force: false });
        await call('PATCH', `/pulls/${pr.number}`, { body });
        return { url: pr.url, number: pr.number, updated: true };
      }
      const branch = BRANCH + now.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
      await call('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: commit.sha });
      try {
        const created = await call('POST', '/pulls', { title: TITLE, head: branch, base, body });
        return { url: created.html_url, number: created.number, updated: false };
      } catch (e) {
        await call('DELETE', `/git/refs/heads/${branch}`).catch(() => {}); // do not leave a branch without a PR
        throw e;
      }
    },
  };
}

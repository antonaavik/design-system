// Calls the GitHub API for one repository and explains errors in plain words. Knows nothing about any feature.
export function githubApi({ fetch, token, owner, repo }) {
  const root = `https://api.github.com/repos/${owner}/${repo}`;

  async function call(method, path, body, accept = 'application/vnd.github+json') {
    let res;
    try {
      res = await fetch(root + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch { throw new Error('Could not reach GitHub. Check your connection and try again.'); }
    if (res.ok) return res.status === 204 ? null : accept.includes('raw') ? res.text() : res.json();
    if (res.status === 401) throw Object.assign(new Error('GitHub did not accept the token. It may have expired.'), { auth: true });
    if (res.status === 403 || res.status === 404)
      throw Object.assign(new Error(`The GitHub token cannot do this in ${owner}/${repo}. It needs read and write access to Contents and Pull requests.`), { auth: true });
    if (res.status === 409 || res.status === 422) throw new Error('GitHub refused the change, probably because the branch was just updated. Check again.');
    throw new Error(`GitHub answered with an error (${res.status}). Try again later.`);
  }

  return call;
}

// What happens behind the buttons. Kept apart from main.mjs so it can be tested without Figma.
import { readVariables } from '../../../variables/read-figma.mjs';
import { verify } from '../../../variables/verify.mjs';
import { makeOutput, readOutput } from '../../../variables/output.mjs';
import { changes, count, lines, markdown } from '../../../variables/changes.mjs';
import { variablesPullRequest } from './pull-request.mjs';

const TOKEN = 'github-token';
const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);

export function createFlow({ figma, fetch, config, post }) {
  let shown = null; // what the designer last reviewed

  async function prepare(token) {
    const doc = await readVariables(figma);
    const { errors } = verify(doc);
    if (errors.length) return { errors };
    const files = makeOutput(doc); // throws if two variables would get the same CSS name
    const client = variablesPullRequest({ fetch, token, ...config });
    const state = await client.state();
    const list = changes(readOutput(state.baseFiles), doc);
    const upToDate = same(files, state.pr ? state.prFiles : state.baseFiles) || (!count(list) && !state.pr);
    const key = JSON.stringify([files, state.baseSha, state.pr?.sha ?? null]);
    return { files, client, state, list, upToDate, key };
  }

  function show(p, notice) {
    shown = p.errors || p.upToDate ? null : p.key;
    if (p.errors) return post({ view: 'problems', errors: p.errors });
    post({ view: p.upToDate ? 'current' : 'review', groups: lines(p.list), pr: p.state.pr && { url: p.state.pr.url, number: p.state.pr.number }, notice });
  }

  const actions = {
    async check(token) { show(await prepare(token)); },
    async send(token) {
      const p = await prepare(token);
      if (p.errors || p.upToDate || p.key !== shown) return show(p, 'Something changed since you checked. Review the list again.');
      shown = null; // a second click must not send twice
      const result = await p.client.send({ files: p.files, body: markdown(p.list), state: p.state });
      post({ view: 'sent', pr: { url: result.url, number: result.number }, updated: result.updated });
    },
  };

  let busy = false;
  return async function handle(message) {
    if (busy) return;
    busy = true;
    try {
      if (figma.fileKey && figma.fileKey !== config.fileKey)
        return post({ view: 'error', message: `This plugin only works in the Design-System file, not in “${figma.root.name}”.`, final: true });
      if (message.type === 'save-token') await figma.clientStorage.setAsync(TOKEN, message.token.trim());
      if (message.type === 'forget-token') await figma.clientStorage.deleteAsync(TOKEN);
      const token = await figma.clientStorage.getAsync(TOKEN);
      if (!token) return post({ view: 'token', repo: `${config.owner}/${config.repo}` });
      post({ view: 'busy', message: message.type === 'send' ? 'Sending to GitHub…' : 'Checking variables…' });
      await (message.type === 'send' ? actions.send : actions.check)(token);
    } catch (e) {
      post({ view: 'error', message: e.message, auth: Boolean(e.auth) });
    } finally { busy = false; }
  };
}

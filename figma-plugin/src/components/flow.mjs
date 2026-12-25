// What the Component tab does. Kept apart from main.mjs so it can be tested without Figma.
import { chooseComponent, readComponent } from './read-component.mjs';
import { checkComponent, cleanSpec } from './check-component.mjs';
import { issueBody, issueTitle } from './issue-text.mjs';
import { componentIssue } from './issue.mjs';

export function componentsFlow({ figma, fetch, config, post }) {
  let shown = null; // what the designer last reviewed
  let last = null; // the id of the component last chosen

  function choose() {
    const node = chooseComponent(figma.currentPage, last);
    if (node) last = node.id;
    return node;
  }

  function open() {
    shown = null;
    post({ view: 'component', name: choose()?.name ?? null });
  }

  async function prepare(token, message) {
    const node = choose();
    if (!node) return null;
    const component = await readComponent(figma, node);
    const spec = cleanSpec(message.spec ?? '', component.name);
    const client = componentIssue({ fetch, token, ...config });
    const [css, existing] = await Promise.all([client.css(), client.find(node.id)]);
    const problems = checkComponent(component, spec, css);
    if (problems.length) return { component, problems };
    const title = issueTitle(component), body = issueBody(component, spec, config.fileKey);
    return { component, client, existing, title, body, key: JSON.stringify([existing?.number ?? null, title, body]), same: existing?.body === body && existing.title === title && existing.labelled };
  }

  function show(p, notice) {
    shown = null;
    if (!p) return open();
    const { name, variants, properties } = p.component;
    if (p.problems) return post({ view: 'component-problems', name, errors: p.problems });
    const issue = p.existing && { url: p.existing.url, number: p.existing.number };
    if (p.same) return post({ view: 'component-current', name, issue });
    shown = p.key;
    post({ view: 'component-review', name, issue, notice, variants: variants.length, properties: properties.map((x) => x.name) });
  }

  return {
    open,
    async 'check-component'(token, message) {
      post({ view: 'busy', message: 'Checking the component…' });
      show(await prepare(token, message));
    },
    async 'send-component'(token, message) {
      post({ view: 'busy', message: 'Sending to GitHub…' });
      const p = await prepare(token, message);
      if (!p || p.problems || p.same || p.key !== shown) return show(p, 'Something changed since you checked. Look again before sending.');
      shown = null; // a second click must not send twice
      const issue = await p.client.send(p);
      post({ view: 'component-sent', name: p.component.name, issue: { url: issue.url, number: issue.number }, updated: Boolean(p.existing) });
    },
  };
}

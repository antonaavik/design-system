// Writes the GitHub issue for a component. The agent cannot open Figma, so the text holds everything it needs.
import { ITSELF } from './read-component.mjs';
import { SPEC_START, SPEC_END } from './check-component.mjs';

const LIMIT = 65536; // GitHub's limit for the text of an issue
export const marker = (id) => `<!-- figma-component: ${id} -->`;
export const issueTitle = (component) => `Build ${component.name}`;

const cell = (text) => String(text).replace(/\|/g, '\\|').replace(/\s+/g, ' ');
const show = (v) => (v ? (v.variable ? `\`${v.variable}\`${v.note ? `, ${v.note}` : ''}` : cell(v.fixed)) : '–');
const table = (head, rows) => [`| ${head.map((h) => `**${h}**`).join(' | ')} |`, `|${'---|'.repeat(head.length)}`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

// All groups of names, smallest first: [], [a], [b], [a, b]
function groups(names) {
  const all = names.reduce((sets, n) => [...sets, ...sets.map((s) => [...s, n])], [[]]);
  return all.sort((a, b) => a.length - b.length);
}

// For each part, says once what never changes, and otherwise shows only the properties a value depends on.
export function componentTables({ variants }) {
  const names = Object.keys(variants[0].options);
  const pick = (v, by) => by.map((n) => v.options[n]);
  const facts = [];
  for (const { parts } of variants) for (const [part, values] of Object.entries(parts)) for (const fact of Object.keys(values))
    if (!facts.some((f) => f.part === part && f.fact === fact)) facts.push({ part, fact });

  const tables = new Map();
  for (const f of facts) {
    const value = (v) => show(v.parts[f.part]?.[f.fact]);
    const by = groups(names).find((g) => {
      const seen = new Map();
      return variants.every((v) => { const key = JSON.stringify(pick(v, g)); if (!seen.has(key)) seen.set(key, value(v)); return seen.get(key) === value(v); });
    });
    const key = JSON.stringify([f.part, by]);
    if (!tables.has(key)) tables.set(key, { part: f.part, by, facts: [] });
    tables.get(key).facts.push({ name: f.fact, value });
  }

  const out = [];
  for (const part of [...new Set(facts.map((f) => f.part))]) {
    out.push(`#### ${part === ITSELF ? 'The component itself' : part}`);
    for (const t of [...tables.values()].filter((x) => x.part === part).sort((a, b) => a.by.length - b.by.length)) {
      if (!t.by.length) { out.push(t.facts.map((f) => `- ${f.name}: ${f.value(variants[0])}`).join('\n')); continue; }
      const rows = new Map();
      for (const v of variants) { if (!v.parts[part]) continue; const key = pick(v, t.by); rows.set(JSON.stringify(key), [...key.map(cell), ...t.facts.map((f) => f.value(v))]); }
      out.push(table([...t.by, ...t.facts.map((f) => f.name)], [...rows.values()]));
    }
  }
  return out.join('\n\n');
}

export function issueBody(component, spec, fileKey) {
  const properties = component.properties.map((p) => [`\`${p.name}\``, p.options ? p.options.map((o) => `\`${o}\``).join(', ') : p.type.toLowerCase().replace('_', ' '), cell(p.default)]);
  const body = `${marker(component.id)}
Build the **${component.name}** component in React.

- Follow **Components** in \`CLAUDE.md\`.
- Folder: \`components/${component.folder}/\`
- Figma: [${component.name}](https://www.figma.com/design/${fileKey}?node-id=${component.id.replace(':', '-')})
- The spec says how the component behaves. The Figma details below it say how it looks.
- If they disagree or something is missing, ask in a comment and stop. Do not guess.
- You cannot open Figma. Build from the tables below, and list in the pull request what a person must compare with Figma.
- Skip \`${component.folder}.figma.ts\`. Code Connect comes after the Figma library is published.

${SPEC_START}
${spec}
${SPEC_END}

---

## Figma details

Read from the component by Send to Code. Names like \`accent/default\` are variables, in CSS \`--accent-default\`. “–” means none.
${component.description ? `\n> ${component.description.trim().replace(/\n/g, '\n> ')}\n` : ''}
### Properties

${properties.length ? table(['Property', 'Values', 'Default'], properties) : 'None.'}

### Parts

${componentTables(component)}
`;
  if (body.length > LIMIT) throw new Error(`The issue would be too long for GitHub (${body.length} of ${LIMIT} characters). Shorten the spec or split the component.`);
  return body;
}

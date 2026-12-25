// Checks a component against its spec before anything is sent. Returns problems in plain words.
import { rules } from '../../../variables/lib.mjs';
import { cssName } from '../../../variables/css.mjs';
import { ITSELF } from './read-component.mjs';

export const SECTIONS = ['Colours', 'Size and spacing', 'Behaviour', 'Accessibility', 'React', 'Done when'];
export const SPEC_START = '<!-- spec:start -->', SPEC_END = '<!-- spec:end -->';

// Pasted text, with the same line endings everywhere and no empty lines around it. Adds the title if it was not copied.
export function cleanSpec(text, name) {
  const spec = text.replace(/\r\n?/g, '\n').trim();
  return /^# /.test(spec) ? spec : `# ${name}\n\n${spec}`;
}

const inText = (text, word) => new RegExp(`(^|[^\\w-])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\w-])`, 'im').test(text);
const quote = (names) => names.map((n) => `“${n}”`).join(', ');

export function checkComponent(component, spec, css) {
  const problems = [];
  const title = spec.match(/^# (.+)/)[1].trim();
  if (title.toLowerCase() !== component.name.trim().toLowerCase()) return [`This spec is for “${title}”, but “${component.name}” is selected.`];

  const headings = [...spec.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim().toLowerCase());
  if (!headings.length) return ['This does not look like a spec: it has no sections. Copy the whole spec in Figma and paste it again.'];
  const missing = SECTIONS.filter((s) => !headings.includes(s.toLowerCase()));
  if (missing.length) problems.push(`The spec has no section ${quote(missing)}.`);
  if (spec.includes(SPEC_START) || spec.includes(SPEC_END)) problems.push(`The spec contains ${SPEC_START} or ${SPEC_END}. Those mark where the spec starts and ends in the issue, so remove them.`);

  for (const p of component.properties) {
    if (p.type === 'VARIANT') {
      const unknown = p.options.filter((o) => !inText(spec, o));
      if (unknown.length) problems.push(`The spec does not mention ${p.name} ${quote(unknown)}.`);
    } else if (p.type !== 'TEXT' && !inText(spec, p.name)) problems.push(`The spec does not mention the property “${p.name}”.`);
  }

  // Variables and raw values, each reported once with one example of where it is.
  const used = new Map(), raw = new Map();
  for (const { options, parts } of component.variants) for (const [part, facts] of Object.entries(parts)) for (const [fact, value] of Object.entries(facts)) {
    const where = `${part === ITSELF ? 'the component itself' : `“${part}”`}${Object.keys(options).length ? ` in ${Object.values(options).join(', ')}` : ''}`;
    if (value.variable) { if (!used.has(value.variable)) used.set(value.variable, { ...value, where }); }
    else if (value.raw) { const key = `${part}: ${fact} ${value.fixed}`; if (!raw.has(key)) raw.set(key, `Raw value ${value.fixed} for ${fact} of ${where}. Use a variable.`); }
  }
  problems.push(...raw.values());

  const ready = new Set([...css.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1])), notSent = [];
  for (const [name, { collection, where }] of used) {
    if (!collection) problems.push(`A variable from another file is used on ${where}.`);
    else if (rules.collections[collection]?.hidden !== false) problems.push(`${collection}.${name} is used on ${where}. Components may only use Semantic and Layout variables.`);
    else if (!ready.has(cssName(collection, name))) notSent.push(name);
  }
  if (notSent.length) problems.push(`Not in the code yet: ${notSent.join(', ')}. Send the variables and merge that pull request first.`);

  const named = new Set([...spec.matchAll(/`([a-z][a-z0-9-]*(?:\/[a-z0-9-]+)+)`/g)].map((m) => m[1]).filter((n) => component.variableGroups.includes(n.split('/')[0])));
  const unnamed = [...used.keys()].filter((n) => used.get(n).collection && !named.has(n)), unused = [...named].filter((n) => !used.has(n));
  if (unnamed.length) problems.push(`The component uses ${unnamed.join(', ')}, but the spec does not name ${unnamed.length > 1 ? 'them' : 'it'}.`);
  if (unused.length) problems.push(`The spec names ${unused.join(', ')}, but the component does not use ${unused.length > 1 ? 'them' : 'it'}.`);
  return problems;
}

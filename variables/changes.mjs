// Lists what changed between two sets of variables, matched by Figma ID so a rename is one change.
import { index, parseAlias } from './lib.mjs';

export function changes(before, after) {
  const old = before ?? { collections: [] };
  const oldIndex = index(old), newIndex = index(after);
  const target = (value, idx) => {
    const a = parseAlias(value);
    return a ? idx.get(`${a.collection}.${a.name}`)?.id ?? value : value;
  };
  const byId = new Map(old.collections.flatMap((c) => c.variables.map((v) => [v.id, { c, v }])));
  const result = { modes: [], added: [], renamed: [], changed: [], deleted: [] };
  const seen = new Set();

  for (const c of after.collections) {
    const was = old.collections.find((x) => x.name === c.name);
    if (was) {
      for (const m of c.modes) if (!was.modes.includes(m)) result.modes.push(`${c.name}: added ${m}`);
      for (const m of was.modes) if (!c.modes.includes(m)) result.modes.push(`${c.name}: removed ${m}`);
    }
    for (const v of c.variables) {
      const name = `${c.name}.${v.name}`;
      const match = byId.get(v.id);
      if (!match) { result.added.push({ name, values: v.values }); continue; }
      seen.add(v.id);
      const from = `${match.c.name}.${match.v.name}`;
      if (from !== name) result.renamed.push({ name, from });
      const details = [];
      for (const m of c.modes) {
        if (!match.c.modes.includes(m)) continue; // reported once as a new mode
        if (target(match.v.values[m], oldIndex) !== target(v.values[m], newIndex))
          details.push({ mode: c.modes.length > 1 ? m : null, from: match.v.values[m], to: v.values[m] });
      }
      if ([...match.v.scopes].sort().join() !== [...v.scopes].sort().join()) details.push({ note: 'where it can be used' });
      if (match.v.description !== v.description) details.push({ note: 'description' });
      if (details.length) result.changed.push({ name, details });
    }
  }
  for (const [id, { c, v }] of byId) if (!seen.has(id)) result.deleted.push({ name: `${c.name}.${v.name}` });
  return result;
}

export const count = (c) => Object.values(c).reduce((n, list) => n + list.length, 0);

export function lines(c) {
  const show = (v) => String(v).replace(/^\{(.*)\}$/, '$1');
  return {
    Modes: c.modes,
    Deleted: c.deleted.map((x) => x.name),
    Renamed: c.renamed.map((x) => `${x.from} → ${x.name}`),
    Changed: c.changed.flatMap((x) => x.details.map((d) => d.note
      ? `${x.name}: ${d.note}`
      : `${x.name}${d.mode ? ` (${d.mode})` : ''}: ${show(d.from)} → ${show(d.to)}`)),
    Added: c.added.map((x) => `${x.name}: ${[...new Set(Object.values(x.values).map(show))].join(' / ')}`),
  };
}

const MAX_LINES = 300; // GitHub limits the PR description to 65,536 characters
export function markdown(c) {
  const out = ['Sent from Figma. Do not edit these files by hand: change the variables in Figma and send again.', ''];
  let left = MAX_LINES;
  for (const [title, items] of Object.entries(lines(c))) {
    if (!items.length) continue;
    out.push(`### ${title} (${items.length})`, ...items.slice(0, left).map((l) => `- \`${l}\``));
    if (items.length > left) out.push(`- …and ${items.length - left} more, see the files`);
    out.push('');
    left = Math.max(0, left - items.length);
  }
  if (!count(c)) out.push('Figma now matches the main branch, so this PR has no changes left and can be closed.', '');
  return out.join('\n');
}

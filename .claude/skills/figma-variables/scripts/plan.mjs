// Usage: node plan.mjs <live.json> <draft.json> <out-dir> [--allow-delete]
// Compares the draft with live Figma, prints the changes, and writes plan-1.js, plan-2.js... to run through use_figma.
import { readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LAYERS, hash, index, parseAlias, readJson } from './lib.mjs';
import { verify } from '../../../../variables/verify.mjs';

const MAX_CHARS = 40000; // use_figma accepts 50,000
const template = readFileSync(new URL('./figma/write.js', import.meta.url), 'utf8');

export function diff(live, draft) {
  const liveIndex = index(live), draftIndex = index(draft);
  // A draft variable without an id is matched to the live one with its name, unless another entry holds that id.
  const claimed = new Set(draft.collections.flatMap((c) => c.variables.map((v) => v.id).filter(Boolean)));
  for (const [key, v] of draftIndex) {
    const match = liveIndex.get(key);
    if (!v.id && match && !claimed.has(match.id)) draftIndex.set(key, { ...v, id: match.id });
  }
  // Compare aliases by variable ID, so renaming a target is not a change to everything pointing at it.
  const norm = (value, idx) => {
    const a = parseAlias(value);
    const id = a && (idx.get(`${a.collection}.${a.name}`)?.id ?? (a.collection === 'External' ? a.name : null));
    return id ? `@${id}` : value ?? null;
  };
  const ops = { collection: [], mode: [], rename: [], create: [], update: [], delete: [] };
  const kept = new Set();
  const order = (c) => { const i = LAYERS.indexOf(c.name); return i < 0 ? LAYERS.length : i; };

  for (const c of [...draft.collections].sort((a, b) => order(a) - order(b))) {
    const old = live.collections.find((x) => (c.id ? x.id === c.id : x.name === c.name));
    if (c.id && !old) throw new Error(`Collection ${c.name} no longer exists in Figma`);
    if (old && old.name !== c.name) throw new Error(`Rename collection ${old.name} by hand in Figma`);
    if (!old) ops.collection.push({ op: 'collection', name: c.name, modes: c.modes });
    else {
      const gone = old.modes.filter((m) => !c.modes.includes(m));
      if (gone.length) throw new Error(`Remove or rename modes by hand in Figma: ${c.name} ${gone.join(', ')}`);
      for (const m of c.modes) if (!old.modes.includes(m)) ops.mode.push({ op: 'mode', collection: c.name, name: m });
    }
    for (const { name } of c.variables) {
      const v = draftIndex.get(`${c.name}.${name}`);
      const was = v.id && old?.variables.find((x) => x.id === v.id);
      if (v.id && !was) throw new Error(`${c.name}.${v.name} no longer exists in Figma`);
      if (!was) {
        ops.create.push({ op: 'create', collection: c.name, name: v.name, type: v.type, scopes: v.scopes, description: v.description ?? '', values: v.values });
        continue;
      }
      kept.add(was.id);
      if (was.type !== v.type) throw new Error(`${c.name}.${v.name}: a variable's type cannot change`);
      if (was.name !== v.name) ops.rename.push({ op: 'rename', id: was.id, name: was.name, before: { name: was.name }, after: { name: v.name } });
      const before = {}, after = {};
      if ([...was.scopes].sort().join() !== [...v.scopes].sort().join()) { before.scopes = was.scopes; after.scopes = v.scopes; }
      if ((was.description ?? '') !== (v.description ?? '')) { before.description = was.description ?? ''; after.description = v.description ?? ''; }
      for (const m of c.modes) {
        const from = norm(was.values[m], liveIndex);
        if (from === norm(v.values[m], draftIndex)) continue;
        (before.values ??= {})[m] = from;
        (after.values ??= {})[m] = v.values[m];
      }
      if (Object.keys(after).length) ops.update.push({ op: 'update', id: was.id, name: v.name, before, after });
    }
  }
  for (const c of [...live.collections].sort((a, b) => order(b) - order(a))) {
    if (!draft.collections.some((x) => x.name === c.name)) throw new Error(`Delete collection ${c.name} by hand in Figma`);
    for (const v of c.variables) if (!kept.has(v.id))
      ops.delete.push({ op: 'delete', id: v.id, name: v.name, before: { name: v.name, values: Object.fromEntries(c.modes.map((m) => [m, norm(v.values[m], liveIndex)])) } });
  }
  return ops;
}

// Shorten runs of similar new variables. figma/write.js unpacks them, and the checksum covers the unpacked plan.
export function pack(plan) {
  const out = [];
  for (const op of plan) {
    if (op.op !== 'create' || op.description) { out.push(op); continue; }
    const modes = Object.keys(op.values), values = Object.values(op.values);
    const aliases = values.map(parseAlias);
    const target = aliases.every((a) => a && a.collection === aliases[0].collection) ? aliases[0].collection : null;
    const head = { collection: op.collection, type: op.type, scopes: op.scopes, modes, target };
    const last = out.at(-1);
    const { rows, ...lastHead } = last?.rows ? last : {};
    const row = [op.name, ...(target ? aliases.map((a) => a.name) : values)];
    if (rows && JSON.stringify(lastHead) === JSON.stringify(head)) rows.push(row);
    else out.push({ ...head, rows: [row] });
  }
  return out;
}

export function scripts(ops) {
  const chunks = [[]];
  let size = template.length;
  for (const op of Object.values(ops).flat()) {
    const n = JSON.stringify(op).length + 1;
    if (chunks.at(-1).length && size + n > MAX_CHARS) { chunks.push([]); size = template.length; }
    chunks.at(-1).push(op);
    size += n;
  }
  return chunks.filter((c) => c.length).map((c) => {
    const json = JSON.stringify(c);
    return template.replace('__PLAN__', () => JSON.stringify(pack(c))).replace('__CHECKSUM__', hash(json));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const allowDelete = process.argv.includes('--allow-delete');
  const [liveFile, draftFile, out] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const draft = readJson(draftFile);
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (/^plan-\d+\.js$/.test(f)) rmSync(join(out, f)); // never leave an old plan to run

  const { errors } = verify(draft);
  const ops = errors.length ? null : diff(readJson(liveFile), draft);
  if (errors.length) {
    console.log(`Draft breaks the rules, no plan written:\n${errors.map((e) => `✗ ${e}`).join('\n')}`);
    process.exitCode = 1;
  } else {
    const line = (o) => ({
      collection: () => `+ collection ${o.name} (${o.modes?.join(', ')})`,
      mode: () => `+ mode ${o.collection}: ${o.name}`,
      create: () => `+ ${o.collection}.${o.name} ${JSON.stringify(o.values)}`,
      rename: () => `~ ${o.before.name} renamed to ${o.after.name}`,
      update: () => `~ ${o.name} ${JSON.stringify(o.after)}`,
      delete: () => `- ${o.name}`,
    })[o.op]();
    Object.values(ops).flat().forEach((o) => console.log(line(o)));
    if (ops.delete.length && !allowDelete) {
      console.log(`\n${ops.delete.length} deletions, no plan written. Check usage, get approval, then add --allow-delete.`);
      process.exitCode = 1;
    } else {
      const files = scripts(ops);
      files.forEach((s, i) => writeFileSync(join(out, `plan-${i + 1}.js`), s));
      console.log(`\n${files.length ? `Wrote ${files.length} script(s) to ${out}` : 'No changes'}`);
    }
  }
}

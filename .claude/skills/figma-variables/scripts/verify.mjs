// Usage: node verify.mjs <variables.json>   Exits 1 if any rule is broken.
import { pathToFileURL } from 'node:url';
import { rules, LAYERS, readJson, parseAlias, index, resolve, contrast } from './lib.mjs';

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)+$/;
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

export function verify(doc) {
  const errors = [];
  const vars = index(doc);

  for (const name of LAYERS)
    if (!doc.collections.some((c) => c.name === name)) errors.push(`Missing collection: ${name}`);

  const seenCollections = new Set();
  for (const c of doc.collections) {
    const rule = rules.collections[c.name];
    if (!rule) { errors.push(`Unknown collection: ${c.name}`); continue; }
    if (seenCollections.has(c.name)) errors.push(`Duplicate collection: ${c.name}`);
    seenCollections.add(c.name);
    if (!same(c.modes, rule.modes))
      errors.push(`${c.name}: modes are ${c.modes.join(', ')}; expected ${rule.modes.join(', ')}`);

    const seen = new Set();
    for (const v of c.variables) {
      const at = `${c.name}.${v.name}`;
      if (seen.has(v.name)) errors.push(`${at}: duplicate name`);
      seen.add(v.name);
      if (!NAME.test(v.name)) errors.push(`${at}: name must be lowercase group/name with hyphens`);
      if (rules.purposeNamed.includes(c.name)) {
        const word = v.name.split(/[/-]/).find((w) => rules.appearanceWords.includes(w));
        if (word) errors.push(`${at}: named by appearance ("${word}"), use its purpose`);
      }
      if (!rule.types.includes(v.type)) errors.push(`${at}: type ${v.type} is not allowed in ${c.name}`);
      if (rule.hidden && v.scopes.length) errors.push(`${at}: must be hidden from pickers (no scopes)`);
      if (!rule.hidden && (!v.scopes.length || v.scopes.includes('ALL_SCOPES')))
        errors.push(`${at}: needs specific scopes`);

      for (const mode of c.modes) {
        const value = v.values[mode];
        if (value === undefined || value === null) { errors.push(`${at} [${mode}]: no value`); continue; }
        const alias = parseAlias(value);
        if (!rule.pointsTo) {
          if (alias) errors.push(`${at} [${mode}]: must hold a raw value, not ${value}`);
          else if (v.type === 'COLOR' && !HEX.test(value)) errors.push(`${at} [${mode}]: ${value} is not a hex colour`);
          else if (v.type === 'FLOAT' && !(Number.isFinite(value) && value >= 0)) errors.push(`${at} [${mode}]: ${value} is not a valid size`);
          continue;
        }
        if (!alias) { errors.push(`${at} [${mode}]: raw value ${value}; must point to ${rule.pointsTo}`); continue; }
        if (alias.collection !== rule.pointsTo) { errors.push(`${at} [${mode}]: points to ${alias.collection}; must point to ${rule.pointsTo}`); continue; }
        const target = vars.get(`${alias.collection}.${alias.name}`);
        if (!target) errors.push(`${at} [${mode}]: ${value} does not exist`);
        else if (target.type !== v.type) errors.push(`${at} [${mode}]: ${v.type} points to ${target.type} ${value}`);
      }
    }
  }

  const paired = new Set(rules.contrast.flatMap((p) => p.text));
  const semantic = doc.collections.find((c) => c.name === 'Semantic');
  for (const v of semantic?.variables ?? [])
    if (/(^text\/|\/text$)/.test(v.name) && !paired.has(v.name) && !rules.contrastExempt.includes(v.name))
      errors.push(`Semantic.${v.name}: text colour has no contrast pair in rules.json`);

  let pairs = 0;
  const { Brand, Semantic } = rules.collections;
  for (const { min, text, on } of rules.contrast) for (const t of text) for (const b of on) {
    const missing = [t, b].filter((n) => !vars.has(`Semantic.${n}`));
    if (missing.length) { errors.push(`Contrast pair ${t} on ${b}: ${missing.join(', ')} does not exist`); continue; }
    for (const brand of Brand.modes) for (const theme of Semantic.modes) {
      const modes = { Brand: brand, Semantic: theme };
      const [fg, bg] = [t, b].map((n) => resolve(doc, vars, 'Semantic', n, modes));
      if (typeof fg !== 'string' || typeof bg !== 'string') continue; // already reported above
      if (fg.length !== 7 || bg.length !== 7) { errors.push(`${t} on ${b} [${brand}, ${theme}]: transparent colours cannot be checked`); continue; }
      pairs++;
      const ratio = contrast(fg, bg);
      if (ratio < min) errors.push(`${t} on ${b} [${brand}, ${theme}]: contrast ${ratio.toFixed(2)}, needs ${min}`);
    }
  }

  const { variable, min } = rules.touchTarget;
  for (const brand of Brand.modes) {
    const size = resolve(doc, vars, 'Layout', variable, { Brand: brand });
    if (!(size >= min)) errors.push(`Layout.${variable} [${brand}]: ${size ?? 'missing'}, needs at least ${min}`);
  }
  return { errors, pairs, count: vars.size };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { errors, pairs, count } = verify(readJson(process.argv[2]));
  errors.forEach((e) => console.log(`✗ ${e}`));
  console.log(`${count} variables, ${pairs} contrast checks, ${errors.length} problems`);
  process.exitCode = errors.length ? 1 : 0;
}

// Shared by the figma-variables skill, the Figma plugin and the GitHub check. No Node APIs here: the plugin bundles this folder.
import rules from './rules.json' with { type: 'json' };

export { rules };
export const LAYERS = Object.keys(rules.collections);

// FNV-1a. The same function is in the skill's figma/read.js and figma/write.js.
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

// "{Brand.primary/600}" -> { collection: "Brand", name: "primary/600" }
export function parseAlias(value) {
  const m = typeof value === 'string' && value.match(/^\{([^.{}]+)\.([^{}]+)\}$/);
  return m ? { collection: m[1], name: m[2] } : null;
}

export function index(doc) {
  const map = new Map();
  for (const c of doc.collections) for (const v of c.variables) map.set(`${c.name}.${v.name}`, v);
  return map;
}

// Follow aliases to a raw value. `modes` picks a mode per collection.
export function resolve(doc, vars, collection, name, modes) {
  let ref = { collection, name };
  for (let hops = 0; hops < 10; hops++) {
    const variable = vars.get(`${ref.collection}.${ref.name}`);
    if (!variable) return undefined;
    const mode = modes[ref.collection] ?? doc.collections.find((c) => c.name === ref.collection).modes[0];
    const value = variable.values[mode];
    const next = parseAlias(value);
    if (!next) return value;
    ref = next;
  }
  return undefined;
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

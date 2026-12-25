// Converts variables to and from token files in the Design Tokens format (2025.10).
import { rules, parseAlias } from './lib.mjs';

export const RESOLVER = 'tokens.resolver.json';
export const slug = (name) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const text = (value) => JSON.stringify(value, null, 2) + '\n';

function toValue(value) {
  const alias = parseAlias(value);
  if (alias) return `{${[slug(alias.collection), ...alias.name.split('/')].join('.')}}`;
  if (typeof value === 'number') return { value, unit: 'px' };
  const [r, g, b, a = 255] = value.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
  const color = { colorSpace: 'srgb', components: [r, g, b].map((n) => +(n / 255).toFixed(4)) };
  if (a < 255) color.alpha = +(a / 255).toFixed(4);
  return { ...color, hex: value.slice(0, 7).toLowerCase() };
}

function fromValue(value) {
  if (typeof value === 'string') {
    const [collection, ...path] = value.slice(1, -1).split('.');
    const name = Object.keys(rules.collections).find((c) => slug(c) === collection) ?? collection;
    return `{${name}.${path.join('/')}}`;
  }
  if ('unit' in value) return value.value;
  const alpha = value.alpha === undefined ? '' : Math.round(value.alpha * 255).toString(16).padStart(2, '0');
  return value.hex + alpha;
}

// Returns { path: file text }. The variables must pass verify() first.
export function toFiles(doc) {
  const files = {};
  const sets = {}, modifiers = {}, order = [];
  for (const [name, rule] of Object.entries(rules.collections)) {
    const c = doc.collections.find((x) => x.name === name);
    const fileFor = (mode) => {
      const root = {};
      for (const v of c.variables) {
        const path = v.name.split('/');
        const group = path.slice(0, -1).reduce((at, key) => (at[key] ??= {}), root);
        const token = { $type: v.type === 'COLOR' ? 'color' : 'dimension', $value: toValue(v.values[mode]) };
        if (v.description) token.$description = v.description;
        token.$extensions = { 'com.figma': { variableId: v.id, scopes: v.scopes } };
        group[path[path.length - 1]] = token;
      }
      return text({ [slug(name)]: root });
    };
    if (rule.modifier) {
      const contexts = {};
      for (const mode of c.modes) {
        const path = `${slug(name)}/${slug(mode)}.json`;
        if (files[path]) throw new Error(`Two modes in ${name} would use the file ${path}`);
        files[path] = fileFor(mode);
        contexts[mode] = [{ $ref: path }];
      }
      modifiers[rule.modifier] = { contexts, default: c.modes[0] };
      order.push({ $ref: `#/modifiers/${rule.modifier}` });
    } else {
      const path = `${slug(name)}.json`;
      files[path] = fileFor(c.modes[0]);
      sets[slug(name)] = { sources: [{ $ref: path }] };
      order.push({ $ref: `#/sets/${slug(name)}` });
    }
  }
  files[RESOLVER] = text({
    $schema: 'https://www.designtokens.org/schemas/2025.10/resolver.json',
    version: '2025.10', sets, modifiers, resolutionOrder: order,
  });
  return files;
}

// Returns null when there are no token files yet.
export function fromFiles(files) {
  if (!files[RESOLVER]) {
    if (Object.keys(files).length) throw new Error(`${RESOLVER} is missing`);
    return null;
  }
  const parse = (path) => {
    if (!files[path]) throw new Error(`${path} is missing`);
    try { return JSON.parse(files[path]); } catch { throw new Error(`${path} is not valid JSON`); }
  };
  const resolver = parse(RESOLVER);
  const collections = Object.entries(rules.collections).map(([name, rule]) => {
    const contexts = rule.modifier
      ? Object.entries(resolver.modifiers[rule.modifier].contexts).map(([mode, [{ $ref }]]) => [mode, $ref])
      : [[rule.modes[0], resolver.sets[slug(name)].sources[0].$ref]];
    const variables = new Map();
    const walk = (node, path, mode) => {
      if (node.$value === undefined) {
        for (const [key, child] of Object.entries(node)) if (key[0] !== '$') walk(child, [...path, key], mode);
        return;
      }
      const key = path.join('/');
      const figma = node.$extensions?.['com.figma'] ?? {};
      if (!variables.has(key)) variables.set(key, {
        id: figma.variableId, name: key, type: node.$type === 'color' ? 'COLOR' : 'FLOAT',
        scopes: figma.scopes ?? [], description: node.$description ?? '', values: {},
      });
      variables.get(key).values[mode] = fromValue(node.$value);
    };
    for (const [mode, path] of contexts) walk(parse(path)[slug(name)] ?? {}, [], mode);
    return { name, modes: contexts.map(([mode]) => mode), variables: [...variables.values()] };
  });
  return { collections };
}

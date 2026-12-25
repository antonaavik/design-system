// Turns variables into CSS custom properties. Links between layers become var().
import { rules, parseAlias } from './lib.mjs';
import { slug } from './tokens.mjs';

// Components use Semantic and Layout, so those names have no prefix: --accent-default, but --brand-primary-600.
const cssName = (collection, name) => {
  const path = name.replace(/\//g, '-');
  return rules.collections[collection].hidden ? `--${slug(collection)}-${path}` : `--${path}`;
};

export function toCss(doc) {
  const names = new Map();
  const out = ['/* Generated from tokens/. Do not edit. Set data-brand and data-theme on the same element, usually <html>. */'];
  for (const c of doc.collections) {
    const { modifier, pointsTo } = rules.collections[c.name];
    for (const v of c.variables) {
      const css = cssName(c.name, v.name);
      if (names.has(css)) throw new Error(`${c.name}.${v.name} and ${names.get(css)} would both be ${css}`);
      names.set(css, `${c.name}.${v.name}`);
    }
    for (const mode of c.modes) {
      const parent = pointsTo && rules.collections[pointsTo].modifier;
      const selector = modifier ? `[data-${modifier}="${slug(mode)}"]` : parent ? `[data-${parent}]` : ':root';
      out.push('', `/* ${c.name}${modifier ? `: ${mode}` : ''} */`, `${selector} {`);
      for (const v of c.variables) {
        const value = v.values[mode];
        const alias = parseAlias(value);
        out.push(`  ${cssName(c.name, v.name)}: ${alias ? `var(${cssName(alias.collection, alias.name)})` : typeof value === 'number' ? `${value}px` : value};`);
      }
      out.push('}');
    }
  }
  return out.join('\n') + '\n';
}

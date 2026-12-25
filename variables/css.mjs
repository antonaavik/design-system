// Turns variables into CSS custom properties. Links between layers become var().
import { rules, parseAlias, index } from './lib.mjs';
import { slug } from './tokens.mjs';

// Components use Semantic and Layout, so those names have no prefix: --accent-default, but --brand-primary-600.
export const cssName = (collection, name) => {
  const path = name.replace(/\//g, '-');
  return rules.collections[collection].hidden ? `--${slug(collection)}-${path}` : `--${path}`;
};

export function toCss(doc) {
  const names = new Map();
  const variables = index(doc);
  // Text sizes are written in rem, so they follow the text size set in the browser. They share the
  // raw size steps with spacing, which stays in px, so rem is written where a layer first uses a step.
  const inRem = (v, alias) => {
    if (!alias || rules.collections[alias.collection].pointsTo || !rules.remGroups.includes(v.name.split('/')[0])) return null;
    const [px] = Object.values(variables.get(`${alias.collection}.${alias.name}`).values);
    return `${px / 16}rem`;
  };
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
        out.push(`  ${cssName(c.name, v.name)}: ${inRem(v, alias) ?? (alias ? `var(${cssName(alias.collection, alias.name)})` : typeof value === 'number' ? `${value}px` : value)};`);
      }
      out.push('}');
    }
  }
  return out.join('\n') + '\n';
}

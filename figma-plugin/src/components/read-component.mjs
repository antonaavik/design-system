// Reads a Figma component: its properties, and for every variant which variable or fixed value each part uses.
import { slug } from '../../../variables/tokens.mjs';

export const ITSELF = 'Component';
const plain = (name) => name.split('#')[0]; // "label#16:0" -> "label"

// The component or component set the selection is in, or null.
export function findComponent(selection) {
  if (selection.length !== 1) return null;
  for (let node = selection[0]; node && node.type !== 'PAGE'; node = node.parent) {
    if (node.type === 'COMPONENT_SET') return node;
    if (node.type === 'COMPONENT' && node.parent?.type !== 'COMPONENT_SET') return node;
  }
  return null;
}

// Whether the plugin should open on the Component tab.
export const isComponentWork = (selection) => Boolean(findComponent(selection)) || (selection.length === 1 && selection[0].type === 'SPEC_BLOCK');

export const componentsOn = (page) => page.findAllWithCriteria({ types: ['COMPONENT_SET', 'COMPONENT'] }).filter((n) => n.parent?.type !== 'COMPONENT_SET');

// Copying the spec means clicking it, so the component does not have to stay selected:
// the selected one, else the last one selected on this page, else the only one on this page.
export function chooseComponent(page, last) {
  const selected = findComponent(page.selection);
  if (selected) return selected;
  const all = componentsOn(page);
  return all.find((n) => n.id === last) ?? (all.length === 1 ? all[0] : null);
}

export async function readComponent(figma, node) {
  const collections = new Map((await figma.variables.getLocalVariableCollectionsAsync()).map((c) => [c.id, c.name]));
  const variables = new Map((await figma.variables.getLocalVariablesAsync()).map((v) => [v.id, v]));
  // A value is { variable, collection } or { fixed, raw }. raw: a variable is expected here.
  const bound = (alias) => {
    const v = variables.get(alias.id);
    return v ? { variable: v.name, collection: collections.get(v.variableCollectionId) } : { variable: 'from another file', collection: null };
  };
  const first = (x) => (Array.isArray(x) ? x[0] : x);

  const size = (n, field) => {
    const alias = first(n.boundVariables?.[field]);
    if (alias) return bound(alias);
    const value = n[field];
    if (typeof value === 'symbol') return { fixed: 'mixed', raw: true };
    if (field === 'lineHeight') return value.unit === 'AUTO' ? { fixed: 'auto', raw: true } : { fixed: `${value.value}${value.unit === 'PIXELS' ? ' px' : '%'}`, raw: true };
    return value ? { fixed: `${value} px`, raw: true } : null;
  };
  const color = (paints) => {
    if (typeof paints === 'symbol') return { fixed: 'mixed', raw: true };
    const shown = (paints ?? []).filter((p) => p.visible !== false);
    if (!shown.length) return null;
    if (shown.length > 1) return { fixed: `${shown.length} layers`, raw: true };
    const [paint] = shown, alias = paint.boundVariables?.color;
    if (alias) return { ...bound(alias), ...((paint.opacity ?? 1) < 1 ? { note: `${Math.round(paint.opacity * 100)}% opacity` } : {}) };
    if (paint.type !== 'SOLID') return { fixed: paint.type.toLowerCase().replace('_', ' '), raw: true };
    return { fixed: '#' + ['r', 'g', 'b'].map((k) => Math.round(paint.color[k] * 255).toString(16).padStart(2, '0')).join(''), raw: true };
  };
  const fixed = (value) => ({ fixed: String(value) });

  async function facts(n, parent) {
    const out = {};
    const set = (name, value) => { if (value) out[name] = value; };
    // One line when all sides match, otherwise one per side.
    const sides = (name, fields) => {
      const values = Object.entries(fields).map(([side, field]) => [side, size(n, field)]);
      if (values.every(([, v]) => JSON.stringify(v) === JSON.stringify(values[0][1]))) set(name, values[0][1]);
      else for (const [side, v] of values) set(`${name}, ${side}`, v);
    };
    if (n.visible === false) set('visibility', fixed('hidden'));
    const refs = n.componentPropertyReferences ?? {};
    if (refs.visible) set('shown by property', fixed(plain(refs.visible)));

    if (n.type === 'INSTANCE') {
      const main = await n.getMainComponentAsync();
      set('is a', fixed(main?.parent?.type === 'COMPONENT_SET' ? main.parent.name : main?.name ?? 'missing component'));
      for (const [name, p] of Object.entries(n.componentProperties ?? {})) set(`its ${plain(name)}`, fixed(p.value));
      return out;
    }
    if (n.type === 'TEXT') {
      set('text', refs.characters ? fixed(`property ${plain(refs.characters)}`) : fixed(`“${n.characters}”`));
      set('text colour', color(n.fills));
      set('text size', size(n, 'fontSize'));
      set('line height', size(n, 'lineHeight'));
      set('font', fixed(typeof n.fontName === 'symbol' ? 'mixed' : `${n.fontName.family} ${n.fontName.style}`));
      set('text align', fixed(n.textAlignHorizontal.toLowerCase()));
      if (n.textTruncation === 'ENDING') set('when too long', fixed(`ellipsis after ${n.maxLines ?? 1} line${(n.maxLines ?? 1) > 1 ? 's' : ''}`));
    } else {
      set('fill', color(n.fills));
    }
    const outline = color(n.strokes);
    if (outline) {
      set('outline', outline);
      set('outline width', fixed(typeof n.strokeWeight === 'symbol' ? 'mixed' : `${n.strokeWeight} px, ${n.strokeAlign.toLowerCase()}`));
    }
    if ('topLeftRadius' in n) sides('corners', { 'top left': 'topLeftRadius', 'top right': 'topRightRadius', 'bottom right': 'bottomRightRadius', 'bottom left': 'bottomLeftRadius' });
    if ((n.opacity ?? 1) < 1) set('opacity', fixed(`${Math.round(n.opacity * 100)}%`));
    const effects = (n.effects ?? []).filter((e) => e.visible !== false);
    if (effects.length) set('effects', fixed(effects.map((e) => e.type.toLowerCase().replace('_', ' ')).join(', ')));

    if (n.layoutMode && n.layoutMode !== 'NONE') {
      set('layout', fixed(n.layoutMode === 'HORIZONTAL' ? 'row' : n.layoutMode === 'VERTICAL' ? 'column' : n.layoutMode.toLowerCase()));
      sides('side padding', { left: 'paddingLeft', right: 'paddingRight' });
      sides('top and bottom padding', { top: 'paddingTop', bottom: 'paddingBottom' });
      // With fewer than two children in the row or column, the gap has no effect.
      if (n.children.filter((c) => c.visible !== false && c.layoutPositioning !== 'ABSOLUTE').length > 1) set('gap', size(n, 'itemSpacing'));
    }
    for (const [name, field] of [['minimum width', 'minWidth'], ['maximum width', 'maxWidth'], ['minimum height', 'minHeight'], ['maximum height', 'maxHeight']]) set(name, size(n, field));
    if (n.layoutPositioning === 'ABSOLUTE') {
      const edges = [n.y, parent.width - n.x - n.width, parent.height - n.y - n.height, n.x].map((x) => Math.round(x * 100) / 100);
      set('placed over the parent', fixed(`top, right, bottom, left: ${edges.join(', ')} px`));
    } else for (const [name, field, length] of [['width', 'layoutSizingHorizontal', 'width'], ['height', 'layoutSizingVertical', 'height']]) {
      const how = { HUG: 'fits its content', FILL: 'fills the parent' }[n[field]];
      set(name, how ? fixed(how) : n[field] === 'FIXED' ? { ...size(n, length), raw: false } : null);
    }
    return out;
  }

  // { "Component": { fill: … }, "label": { … } }
  async function parts(root) {
    const out = {};
    const walk = async (n, parent, path) => {
      let name = path;
      for (let i = 2; name in out; i++) name = `${path} ${i}`;
      out[name] = await facts(n, parent);
      if (n.type === 'INSTANCE') return;
      for (const c of n.children ?? []) await walk(c, n, name === ITSELF ? c.name : `${name} / ${c.name}`);
    };
    await walk(root, null, ITSELF);
    return out;
  }

  const variants = [];
  for (const c of node.type === 'COMPONENT_SET' ? node.children : [node]) variants.push({ options: { ...(node.type === 'COMPONENT_SET' ? c.variantProperties : {}) }, parts: await parts(c) });
  return {
    id: node.id, name: node.name, folder: slug(node.name), description: node.description ?? '',
    properties: Object.entries(node.componentPropertyDefinitions).map(([name, p]) => ({ name: plain(name), type: p.type, default: p.defaultValue, options: p.variantOptions ?? null })),
    variants,
    variableGroups: [...new Set([...variables.values()].map((v) => v.name.split('/')[0]))],
  };
}

// Runs inside Figma through use_figma. Read-only. Set PAGE to 0, then 1, 2... until `pages` is reached.
const PAGE = 0;
const PAGE_CHARS = 12000;

const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16).padStart(8, '0'); };
const hex2 = (n) => Math.round(n * 255).toString(16).padStart(2, '0');
const cols = await figma.variables.getLocalVariableCollectionsAsync();
const all = await figma.variables.getLocalVariablesAsync();
const colById = new Map(cols.map((c) => [c.id, c]));
const varById = new Map(all.map((v) => [v.id, v]));

const show = (value) => {
  if (value === undefined) return null;
  if (value && value.type === 'VARIABLE_ALIAS') {
    const t = varById.get(value.id);
    return t ? `{${colById.get(t.variableCollectionId).name}.${t.name}}` : `{External.${value.id}}`;
  }
  if (value && typeof value === 'object') {
    const a = value.a === undefined ? 1 : value.a;
    return '#' + hex2(value.r) + hex2(value.g) + hex2(value.b) + (a < 1 ? hex2(a) : '');
  }
  return value;
};

const collections = cols.map((c) => ({ id: c.id, name: c.name, modes: c.modes.map((m) => m.name) }));
const variables = cols.flatMap((c) => c.variableIds.map((id) => varById.get(id)).filter(Boolean).map((v) => ({
  id: v.id, collection: c.id, name: v.name, type: v.resolvedType, scopes: [...v.scopes], description: v.description,
  values: Object.fromEntries(c.modes.map((m) => [m.name, show(v.valuesByMode[m.modeId])])),
})));

// Runs of similar variables are packed as rows of [id, name, value per mode]. merge.mjs unpacks them.
const pages = [[]];
let size = 0, lastHead = '';
for (const { id, name, values, ...head } of variables) {
  const row = [id.replace('VariableID:', ''), name, ...Object.values(values)];
  const key = JSON.stringify(head);
  const n = JSON.stringify(row).length + (key === lastHead ? 0 : key.length);
  if (size && size + n > PAGE_CHARS) { pages.push([]); size = 0; lastHead = ''; }
  const groups = pages[pages.length - 1];
  if (key !== lastHead) groups.push({ ...head, rows: [] });
  groups[groups.length - 1].rows.push(row);
  size += n; lastHead = key;
}
return { page: PAGE, pages: pages.length, checksum: hash(JSON.stringify({ collections, variables })), collections, groups: pages[PAGE] };

// Runs inside Figma through use_figma. plan.mjs fills in PLAN and CHECKSUM; do not edit by hand.
// Groups of similar new variables are packed as rows of [name, value per mode].
const PACKED = __PLAN__;
const PLAN = PACKED.flatMap((g) => g.op ? [g] : g.rows.map(([name, ...values]) => ({
  op: 'create', collection: g.collection, name, type: g.type, scopes: g.scopes, description: '',
  values: Object.fromEntries(g.modes.map((m, i) => [m, g.target ? `{${g.target}.${values[i]}}` : values[i]])),
})));
const CHECKSUM = '__CHECKSUM__';

const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16).padStart(8, '0'); };
if (hash(JSON.stringify(PLAN)) !== CHECKSUM) throw new Error('Plan was altered while copying. Nothing written.');

const hex2 = (n) => Math.round(n * 255).toString(16).padStart(2, '0');
const cols = new Map((await figma.variables.getLocalVariableCollectionsAsync()).map((c) => [c.name, c]));
const vars = new Map((await figma.variables.getLocalVariablesAsync()).map((v) => [v.id, v]));
const colName = new Map([...cols.values()].map((c) => [c.id, c.name]));
const byKey = new Map([...vars.values()].map((v) => [`${colName.get(v.variableCollectionId)}.${v.name}`, v]));

const modeId = (c, name) => { const m = c.modes.find((x) => x.name === name); if (!m) throw new Error(`Mode ${name} not found in ${c.name}`); return m.modeId; };
const show = (value) => {
  if (value === undefined) return null;
  if (value && value.type === 'VARIABLE_ALIAS') return '@' + value.id;
  if (value && typeof value === 'object') { const a = value.a === undefined ? 1 : value.a; return '#' + hex2(value.r) + hex2(value.g) + hex2(value.b) + (a < 1 ? hex2(a) : ''); }
  return value;
};
const parse = (value) => {
  if (typeof value !== 'string') return value;
  if (value[0] === '{') {
    const target = byKey.get(value.slice(1, -1));
    if (!target) throw new Error(`${value} not found`);
    return figma.variables.createVariableAlias(target);
  }
  const n = (i) => parseInt(value.slice(i, i + 2), 16) / 255;
  return { r: n(1), g: n(3), b: n(5), a: value.length === 9 ? n(7) : 1 };
};

// 1. Check that Figma still matches what the plan was made from, before writing anything.
const stale = [];
for (const op of PLAN) {
  if (op.op === 'collection' && cols.has(op.name)) stale.push(`Collection ${op.name} already exists`);
  if (op.op === 'create') {
    const existing = byKey.get(`${op.collection}.${op.name}`);
    const renamed = existing && PLAN.some((o) => o.op === 'rename' && o.id === existing.id);
    if (existing && !renamed) stale.push(`${op.collection}.${op.name} already exists`);
  }
  if (!op.id) continue;
  const v = vars.get(op.id);
  if (!v) { stale.push(`${op.name} no longer exists`); continue; }
  const c = cols.get(colName.get(v.variableCollectionId));
  const b = op.before;
  if (b.name !== undefined && b.name !== v.name) stale.push(`${op.name} is now named ${v.name}`);
  if (b.description !== undefined && b.description !== v.description) stale.push(`${op.name}: description changed`);
  if (b.scopes && [...b.scopes].sort().join() !== [...v.scopes].sort().join()) stale.push(`${op.name}: scopes changed`);
  for (const [mode, value] of Object.entries(b.values || {}))
    if (value !== null && show(v.valuesByMode[modeId(c, mode)]) !== value) stale.push(`${op.name} [${mode}]: value changed`);
}
if (stale.length) throw new Error('Figma changed since the last read. Nothing written. ' + stale.join('; '));

// 2. Write.
const createdIds = [], mutatedIds = [], deletedIds = [];
const setValues = (v, c, values) => { for (const [mode, value] of Object.entries(values)) v.setValueForMode(modeId(c, mode), parse(value)); };
for (const op of PLAN) {
  if (op.op === 'collection') {
    const c = figma.variables.createVariableCollection(op.name);
    try {
      c.renameMode(c.modes[0].modeId, op.modes[0]);
      for (const mode of op.modes.slice(1)) c.addMode(mode);
    } catch (e) { c.remove(); throw e; }
    cols.set(op.name, c); createdIds.push(c.id);
  } else if (op.op === 'mode') {
    const c = cols.get(op.collection);
    c.addMode(op.name); mutatedIds.push(c.id);
  } else if (op.op === 'create') {
    const c = cols.get(op.collection);
    const v = figma.variables.createVariable(op.name, c, op.type);
    v.scopes = op.scopes;
    if (op.description) v.description = op.description;
    setValues(v, c, op.values);
    byKey.set(`${op.collection}.${op.name}`, v); createdIds.push(v.id);
  } else if (op.op === 'rename') {
    const v = vars.get(op.id);
    const col = colName.get(v.variableCollectionId);
    byKey.delete(`${col}.${v.name}`);
    v.name = op.after.name;
    byKey.set(`${col}.${v.name}`, v); mutatedIds.push(v.id);
  } else if (op.op === 'update') {
    const v = vars.get(op.id);
    if (op.after.scopes) v.scopes = op.after.scopes;
    if (op.after.description !== undefined) v.description = op.after.description;
    if (op.after.values) setValues(v, cols.get(colName.get(v.variableCollectionId)), op.after.values);
    mutatedIds.push(v.id);
  } else if (op.op === 'delete') {
    vars.get(op.id).remove(); deletedIds.push(op.id);
  } else throw new Error(`Unknown operation ${op.op}`);
}
return { created: createdIds.length, mutated: mutatedIds.length, deleted: deletedIds.length, createdIds, mutatedIds, deletedIds };

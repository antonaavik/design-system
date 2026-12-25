// Reads all local variables inside Figma. Same result as the skill's figma/read.js, which has to be self-contained.
const hex2 = (n) => Math.round(n * 255).toString(16).padStart(2, '0');

export async function readVariables(figma) {
  const cols = await figma.variables.getLocalVariableCollectionsAsync();
  const vars = new Map((await figma.variables.getLocalVariablesAsync()).map((v) => [v.id, v]));
  const colName = new Map(cols.map((c) => [c.id, c.name]));

  const show = (value) => {
    if (value === undefined) return null;
    if (value?.type === 'VARIABLE_ALIAS') {
      const t = vars.get(value.id);
      return t ? `{${colName.get(t.variableCollectionId)}.${t.name}}` : `{External.${value.id}}`;
    }
    if (value && typeof value === 'object') {
      const a = value.a ?? 1;
      return `#${hex2(value.r)}${hex2(value.g)}${hex2(value.b)}${a < 1 ? hex2(a) : ''}`;
    }
    return value;
  };

  return {
    collections: cols.map((c) => ({
      id: c.id, name: c.name, modes: c.modes.map((m) => m.name),
      variables: c.variableIds.map((id) => vars.get(id)).filter(Boolean).map((v) => ({
        id: v.id, name: v.name, type: v.resolvedType, scopes: [...v.scopes], description: v.description,
        values: Object.fromEntries(c.modes.map((m) => [m.name, show(v.valuesByMode[m.modeId])])),
      })),
    })),
  };
}

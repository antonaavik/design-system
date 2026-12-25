// A small stand-in for the parts of the Figma Plugin API the scripts use.
export function mockFigma({ maxModes = 4 } = {}) {
  let n = 0;
  const cols = [], vars = [];
  const collection = (name) => {
    const c = {
      id: `VariableCollectionId:1:${++n}`, name, modes: [{ modeId: `1:${++n}`, name: 'Mode 1' }],
      get variableIds() { return vars.filter((v) => v.variableCollectionId === c.id).map((v) => v.id); },
      renameMode(id, to) { c.modes.find((m) => m.modeId === id).name = to; },
      addMode(to) {
        if (c.modes.length >= maxModes) throw new Error(`Limited to ${maxModes} modes only`);
        const modeId = `1:${++n}`;
        c.modes.push({ modeId, name: to });
        for (const v of vars) if (v.variableCollectionId === c.id) v.valuesByMode[modeId] = v.valuesByMode[c.modes[0].modeId];
        return modeId;
      },
      remove() { cols.splice(cols.indexOf(c), 1); },
    };
    cols.push(c);
    return c;
  };
  const variable = (name, c, resolvedType) => {
    if (vars.some((v) => v.variableCollectionId === c.id && v.name === name)) throw new Error('duplicate variable name');
    const v = {
      id: `VariableID:1:${++n}`, name, resolvedType, variableCollectionId: c.id, scopes: ['ALL_SCOPES'], description: '', valuesByMode: {},
      setValueForMode(id, value) { v.valuesByMode[id] = value; },
      remove() { vars.splice(vars.indexOf(v), 1); },
    };
    vars.push(v);
    return v;
  };
  const page = { id: '0:1', name: 'Page 1', type: 'PAGE', nodes: [], findAll(fn) { return page.nodes.filter(fn); } };
  return {
    cols, vars, page,
    root: { children: [page] },
    getNodeByIdAsync: async () => page,
    setCurrentPageAsync: async () => {},
    getLocalPaintStylesAsync: async () => [], getLocalTextStylesAsync: async () => [], getLocalEffectStylesAsync: async () => [],
    variables: {
      getLocalVariableCollectionsAsync: async () => [...cols],
      getLocalVariablesAsync: async () => [...vars],
      createVariableCollection: collection,
      createVariable: variable,
      createVariableAlias: (v) => ({ type: 'VARIABLE_ALIAS', id: v.id }),
    },
  };
}

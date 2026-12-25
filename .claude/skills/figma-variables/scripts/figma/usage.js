// Runs inside Figma through use_figma. Read-only. Finds what uses the given variables.
// Run once per page: the first result lists all page IDs. Other Figma files are not covered.
const IDS = [];
const PAGE_ID = null;

const page = PAGE_ID ? await figma.getNodeByIdAsync(PAGE_ID) : figma.root.children[0];
if (!page || page.type !== 'PAGE') throw new Error(`Page ${PAGE_ID} not found`);
await figma.setCurrentPageAsync(page);

const uses = Object.fromEntries(IDS.map((id) => [id, { variables: [], styles: [], layerCount: 0, layers: [] }]));
const found = (value) => { const s = JSON.stringify(value) || ''; return IDS.filter((id) => s.includes(`"${id}"`)); };

for (const v of await figma.variables.getLocalVariablesAsync())
  for (const id of found(v.valuesByMode)) uses[id].variables.push(v.name);
const styles = [...await figma.getLocalPaintStylesAsync(), ...await figma.getLocalTextStylesAsync(), ...await figma.getLocalEffectStylesAsync()];
for (const s of styles)
  for (const id of found([s.boundVariables, s.paints, s.effects])) uses[id].styles.push(s.name);
page.findAll((n) => {
  for (const id of found(n.boundVariables)) {
    uses[id].layerCount++;
    if (uses[id].layers.length < 20) uses[id].layers.push({ id: n.id, name: n.name });
  }
  return false;
});
return { page: page.name, pages: figma.root.children.map((p) => ({ id: p.id, name: p.name })), uses };

// Adds a Send to Code button to Figma's properties panel: on every page when nothing is selected, and when one of the given components is.
// "open" must match a command in manifest.json under relaunchButtons.
export function addButtons(figma, config, components = []) {
  if (figma.fileKey && figma.fileKey !== config.fileKey) return;
  const add = (node, text) => {
    try {
      if (node.getRelaunchData().open !== text) node.setRelaunchData({ open: text });
    } catch (e) { // For example, no edit access to the file. The plugin works without the button.
      console.warn(`Could not add the button to ${node.name}: ${e.message ?? e}`);
    }
  };
  add(figma.root, 'Send variables or a component to GitHub');
  // A click usually selects one variant, not the whole set, so variants get the button too.
  for (const node of components) for (const n of [node, ...(node.type === 'COMPONENT_SET' ? node.children : [])]) add(n, 'Send this component to GitHub');
}

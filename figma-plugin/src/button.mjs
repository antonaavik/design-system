// Adds a Send to Code button to Figma's properties panel, shown on every page when nothing is selected.
// "open" must match a command in manifest.json under relaunchButtons.
const BUTTON = { open: 'Check the variables and send them to GitHub' };

export function addButton(figma, config) {
  if (figma.fileKey && figma.fileKey !== config.fileKey) return;
  try {
    if (figma.root.getRelaunchData().open !== BUTTON.open) figma.root.setRelaunchData(BUTTON);
  } catch { /* For example, no edit access to the file. The plugin works without the button. */ }
}

import config from '../config.json' with { type: 'json' };
import { addButtons } from './button.mjs';
import { createSession } from './shared/session.mjs';
import { variablesFlow } from './variables/flow.mjs';
import { componentsFlow } from './components/flow.mjs';
import { componentsOn, isComponentWork } from './components/read-component.mjs';

figma.showUI(__html__, { width: 420, height: 560, themeColors: true });
addButtons(figma, config, componentsOn(figma.currentPage));

const post = (message) => figma.ui.postMessage(message);
const tools = { figma, fetch, config, post };
const handle = createSession({
  figma, config, post,
  features: { variables: variablesFlow(tools), components: componentsFlow(tools) },
  tab: isComponentWork(figma.currentPage.selection) ? 'components' : 'variables',
});
figma.ui.onmessage = handle;
// The window decides whether this matters: only while it waits for a component.
figma.on('selectionchange', () => post({ event: 'selection' }));

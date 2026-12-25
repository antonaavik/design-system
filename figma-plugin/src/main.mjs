import config from '../config.json' with { type: 'json' };
import { addButton } from './button.mjs';
import { createFlow } from './variables/flow.mjs';

figma.showUI(__html__, { width: 420, height: 560, themeColors: true });
addButton(figma, config);
figma.ui.onmessage = createFlow({ figma, fetch, config, post: (message) => figma.ui.postMessage(message) });

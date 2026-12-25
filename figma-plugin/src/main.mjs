import config from '../config.json' with { type: 'json' };
import { createFlow } from './flow.mjs';

figma.showUI(__html__, { width: 420, height: 560, themeColors: true });
figma.ui.onmessage = createFlow({ figma, fetch, config, post: (message) => figma.ui.postMessage(message) });

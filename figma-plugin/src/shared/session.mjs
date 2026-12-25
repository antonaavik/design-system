// Runs one action at a time, only in the right file and with a GitHub token. Passes the rest to the open tab.
const TOKEN = 'github-token';

// features: { tabName: { open(token, message), otherAction(token, message) } }
export function createSession({ figma, config, post, features, tab }) {
  let busy = false;
  return async function handle(message) {
    if (busy) return;
    busy = true;
    try {
      if (figma.fileKey && figma.fileKey !== config.fileKey)
        return post({ view: 'error', message: `This plugin only works in the Design-System file, not in “${figma.root.name}”.`, final: true });
      if (features[message.tab]) tab = message.tab;
      if (message.type === 'save-token') await figma.clientStorage.setAsync(TOKEN, message.token.trim());
      if (message.type === 'forget-token') await figma.clientStorage.deleteAsync(TOKEN);
      const token = await figma.clientStorage.getAsync(TOKEN);
      if (!token) return post({ view: 'token', repo: `${config.owner}/${config.repo}` });
      const feature = features[tab];
      await (feature[message.type] ?? feature.open)(token, message);
    } catch (e) {
      post({ view: 'error', message: e.message, auth: Boolean(e.auth) });
    } finally { busy = false; }
  };
}

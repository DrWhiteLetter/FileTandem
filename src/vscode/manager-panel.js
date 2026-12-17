import { vscode,language } from './localized-vscode.js';
import { randomUUID, randomBytes } from 'node:crypto';
import { ManagerSessions } from '../application/manager-sessions.js';
import { restoreViewState } from '../shared/view-state.js';
import { executionLocation } from './local-proof.js';
import { requireDesktopAccess } from '../application/access-policy.js';

export function registerManager(context) {
  const sessions = new ManagerSessions();
  const panels=new Set();
  let handshakes = 0;
  context.subscriptions.push({ dispose: () => {for (const panel of panels) panel.dispose();sessions.dispose();} });
  const attach = (panel, state) => {
    requireDesktopAccess(executionLocation(context), vscode.workspace.isTrusted);
    const sessionId = randomUUID();
    sessions.create(sessionId, executionLocation(context), state ? 'disconnected' : vscode.workspace.getConfiguration('filetandem').get('demoScenario'));
    const assets = vscode.Uri.joinPath(context.extensionUri,'dist');
    panel.webview.options = {enableScripts:true,localResourceRoots:[assets]};
    let lastResponse;
    const config=vscode.workspace.onDidChangeConfiguration(e => {if (e.affectsConfiguration('filetandem.language') && lastResponse) void panel.webview.postMessage({...lastResponse,locale:language()});});
    const receive = panel.webview.onDidReceiveMessage(message => {
      // Recheck location/trust for each request, not only at panel creation.
      try {
        requireDesktopAccess(executionLocation(context), vscode.workspace.isTrusted);
        const response = sessions.handle(sessionId,message);
        if (response) { if (message.type === 'ready') handshakes++; lastResponse=response;void panel.webview.postMessage({...response,locale:language()}); }
      } catch { /* No effect or credential/error details sent to the webview. */ }
    });
    panel.onDidDispose(() => { panels.delete(panel);sessions.remove(sessionId);receive.dispose();config.dispose(); });
    const script = panel.webview.asWebviewUri(vscode.Uri.joinPath(assets,'webview.js'));
    const style = panel.webview.asWebviewUri(vscode.Uri.joinPath(assets,'webview.css'));
    const nonce = randomBytes(24).toString('base64');
    panel.webview.html = `<!DOCTYPE html><html lang="${language()}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="filetandem-session" content="${sessionId}"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${panel.webview.cspSource}; font-src ${panel.webview.cspSource}; script-src 'nonce-${nonce}';"><link rel="stylesheet" href="${style}"><title>FileTandem</title></head><body><div id="root"></div><script id="filetandem-state" type="application/json" nonce="${nonce}">${JSON.stringify(restoreViewState(state ?? {version:1,hidden:vscode.workspace.getConfiguration('filetandem').get('showHiddenFiles')})).replaceAll('<','\\u003c')}</script><script nonce="${nonce}" src="${script}"></script></body></html>`;
    panels.add(panel);
    return panel;
  };
  const open = () => {
    requireDesktopAccess(executionLocation(context),vscode.workspace.isTrusted);
    return attach(vscode.window.createWebviewPanel('filetandem.demo','FileTandem',vscode.ViewColumn.One,{}));
  };
  context.subscriptions.push(vscode.window.registerWebviewPanelSerializer('filetandem.demo',{
    async deserializeWebviewPanel(panel,state) {
      try { attach(panel,state ?? {}); } catch { panel.dispose(); }
    },
  }));
  context.subscriptions.push(vscode.commands.registerCommand('filetandem.openDemo', () => {
    try { open(); } catch (error) { void vscode.window.showErrorMessage(error.message); }
  }));
  return { open, status: () => ({ handshakes }) };
}

import * as vscode from 'vscode'
import * as fs from 'fs'
import * as path from 'path'
import type { ExtensionMessage, WebviewMessage } from './types/messages'

type MessageHandler = (message: WebviewMessage) => Promise<void>

export class PanelManager {
  static currentPanel: PanelManager | undefined

  private readonly panel: vscode.WebviewPanel
  private readonly disposables: vscode.Disposable[] = []

  private constructor(
    panel: vscode.WebviewPanel,
    private readonly context: vscode.ExtensionContext,
    private readonly onMessage: MessageHandler,
  ) {
    this.panel = panel
    this.panel.webview.html = this.buildHtml()
    this.panel.webview.onDidReceiveMessage(
      (msg: WebviewMessage) => void onMessage(msg),
      undefined,
      this.disposables,
    )
    this.panel.onDidDispose(() => this.dispose(), undefined, this.disposables)
  }

  static createOrShow(
    context: vscode.ExtensionContext,
    onMessage: MessageHandler,
  ): PanelManager {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined

    if (PanelManager.currentPanel) {
      PanelManager.currentPanel.panel.reveal(column)
      return PanelManager.currentPanel
    }

    const panel = vscode.window.createWebviewPanel(
      'branchlens',
      'BranchLens',
      column ?? vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview-ui'),
        ],
      },
    )

    PanelManager.currentPanel = new PanelManager(panel, context, onMessage)
    return PanelManager.currentPanel
  }

  postMessage(message: ExtensionMessage): void {
    this.panel.webview.postMessage(message).then(undefined, () => {
      // Panel may have been disposed
    })
  }

  private buildHtml(): string {
    const webview = this.panel.webview
    const distPath = path.join(
      this.context.extensionPath,
      'dist',
      'webview-ui',
    )
    const indexPath = path.join(distPath, 'index.html')

    let html: string
    try {
      html = fs.readFileSync(indexPath, 'utf-8')
    } catch {
      return this.fallbackHtml()
    }

    const distUri = webview.asWebviewUri(
      vscode.Uri.file(path.join(distPath, 'assets')),
    )

    // Replace relative asset paths with webview URIs
    html = html
      .replace(
        /(src|href)="\.\/assets\//g,
        `$1="${distUri.toString()}/`,
      )
      .replace(/(src|href)="assets\//g, `$1="${distUri.toString()}/`)

    // Inject CSP
    const csp = [
      `default-src 'none'`,
      `img-src ${webview.cspSource} data:`,
      `script-src ${webview.cspSource}`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `font-src ${webview.cspSource}`,
    ].join('; ')

    html = html.replace(
      '<head>',
      `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`,
    )

    return html
  }

  private fallbackHtml(): string {
    return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><title>BranchLens</title></head>
<body style="color: var(--vscode-editor-foreground); background: var(--vscode-editor-background); padding: 2rem; font-family: var(--vscode-font-family);">
  <h2>BranchLens</h2>
  <p>Webview assets not found. Run <code>npm run build</code> to build the extension.</p>
</body>
</html>`
  }

  dispose(): void {
    PanelManager.currentPanel = undefined
    this.panel.dispose()
    for (const d of this.disposables) d.dispose()
    this.disposables.length = 0
  }
}

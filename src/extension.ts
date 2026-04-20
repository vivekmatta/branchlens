import * as vscode from 'vscode'
import { PanelManager } from './panel'
import { MessageRouter } from './messageRouter'
import { GitService } from './git/gitService'
import { GitHubService } from './github/githubService'
import { ConfigService } from './config/configService'
import { registerCommands } from './commands'

let router: MessageRouter | undefined

export function activate(context: vscode.ExtensionContext): void {
  const configService = new ConfigService()
  const gitService = new GitService()
  const githubService = new GitHubService()

  configService.initialize(context)
  gitService.initialize(context, configService)

  // Auto-connect GitHub silently if previously authenticated
  const workspaceRoot = gitService.getWorkspaceRoot()
  if (workspaceRoot && configService.get().githubEnabled) {
    void githubService.tryAutoConnect(workspaceRoot)
  }

  function createPanel(): PanelManager {
    const panel = PanelManager.createOrShow(context, async msg => {
      await router?.handleMessage(msg)
    })

    router = new MessageRouter(panel, gitService, githubService, configService)

    // Send initial data after the webview is ready
    setTimeout(() => {
      void router?.handleMessage({ type: 'REQUEST_BRANCH_DATA' })
      panel.postMessage({ type: 'CONFIG_DATA', payload: configService.get() })
      if (githubService.isConnected()) {
        panel.postMessage({
          type: 'GITHUB_STATUS',
          payload: { connected: true, login: undefined },
        })
      }
    }, 300)

    return panel
  }

  // Config change → push updated config to open panel
  context.subscriptions.push(
    configService.onChange(config => {
      PanelManager.currentPanel?.postMessage({
        type: 'CONFIG_DATA',
        payload: config,
      })
    }),
  )

  registerCommands(
    context,
    createPanel,
    () => {
      if (!router) {
        createPanel()
      }
      return router!
    },
    configService,
  )
}

export function deactivate(): void {
  PanelManager.currentPanel?.dispose()
}

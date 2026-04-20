import * as vscode from 'vscode'
import { PanelManager } from './panel'
import type { ConfigService } from './config/configService'
import type { MessageRouter } from './messageRouter'

export function registerCommands(
  context: vscode.ExtensionContext,
  createPanel: () => PanelManager,
  router: () => MessageRouter,
  configService: ConfigService,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('branchlens.openDashboard', () => {
      createPanel()
    }),

    vscode.commands.registerCommand('branchlens.refreshBranches', async () => {
      await router().handleMessage({ type: 'REQUEST_REFRESH' })
    }),

    vscode.commands.registerCommand('branchlens.connectGitHub', async () => {
      createPanel()
      await router().handleMessage({ type: 'REQUEST_GITHUB_CONNECT' })
    }),

    vscode.commands.registerCommand('branchlens.setBaseBranch', async () => {
      const current = configService.get().baseBranch
      const input = await vscode.window.showInputBox({
        title: 'BranchLens: Set Base Branch',
        prompt: 'Enter the base branch name (leave empty to auto-detect)',
        value: current,
        placeHolder: 'e.g. main, master, develop',
      })
      if (input === undefined) return
      await configService.update({ baseBranch: input })
      vscode.window.showInformationMessage(
        `BranchLens: Base branch set to ${input || '(auto-detect)'}`,
      )
      if (PanelManager.currentPanel) {
        await router().handleMessage({ type: 'REQUEST_REFRESH' })
      }
    }),
  )
}

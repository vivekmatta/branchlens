import * as vscode from 'vscode'
import type { PanelManager } from './panel'
import type { GitService } from './git/gitService'
import type { GitHubService } from './github/githubService'
import type { ConfigService } from './config/configService'
import type { WebviewMessage } from './types/messages'

export class MessageRouter {
  constructor(
    private panel: PanelManager,
    private gitService: GitService,
    private githubService: GitHubService,
    private configService: ConfigService,
  ) {}

  async handleMessage(message: WebviewMessage): Promise<void> {
    switch (message.type) {
      case 'REQUEST_BRANCH_DATA':
      case 'REQUEST_REFRESH':
        await this.sendBranchData()
        break

      case 'REQUEST_COMMIT_GRAPH':
        await this.sendCommitGraph(
          message.payload.branch,
          message.payload.maxCommits,
        )
        break

      case 'REQUEST_COMMIT_DETAILS':
        await this.sendCommitDetails(message.payload.hash)
        break

      case 'CHECKOUT_BRANCH':
        await this.checkoutBranch(message.payload.branchName)
        break

      case 'REQUEST_CONFIG':
        this.panel.postMessage({
          type: 'CONFIG_DATA',
          payload: this.configService.get(),
        })
        break

      case 'REQUEST_GITHUB_STATUS':
        this.panel.postMessage({
          type: 'GITHUB_STATUS',
          payload: this.githubService.getStatus(),
        })
        break

      case 'UPDATE_CONFIG':
        await this.configService.update(message.payload)
        this.panel.postMessage({
          type: 'CONFIG_DATA',
          payload: this.configService.get(),
        })
        break

      case 'REQUEST_GITHUB_CONNECT':
        await this.connectGitHub()
        break

      case 'REQUEST_GITHUB_DISCONNECT':
        this.githubService.disconnect()
        this.panel.postMessage({
          type: 'GITHUB_STATUS',
          payload: { connected: false },
        })
        break
    }
  }

  private async sendBranchData(): Promise<void> {
    const config = this.configService.get()

    try {
      const [branches, currentUserEmail] = await Promise.all([
        this.gitService.getBranchSummaries(
          config.baseBranch,
          config.showRemoteBranches,
        ),
        this.gitService.getCurrentUserEmail(),
      ])

      const baseBranch = branches[0]?.baseBranch ?? (config.baseBranch || 'main')

      this.panel.postMessage({
        type: 'BRANCH_DATA',
        payload: {
          branches,
          baseBranch,
          loading: config.githubEnabled && this.githubService.isConnected(),
          currentUserEmail,
        },
      })

      if (config.githubEnabled && this.githubService.isConnected()) {
        await this.githubService.enrichBranches(branches, enriched => {
          this.panel.postMessage({
            type: 'BRANCH_DATA_PARTIAL',
            payload: { branch: enriched },
          })
        })
        this.panel.postMessage({
          type: 'BRANCH_DATA',
          payload: { branches, baseBranch, loading: false, currentUserEmail },
        })
      }
    } catch (err: unknown) {
      const error = err as Error
      this.panel.postMessage({
        type: 'ERROR',
        payload: { code: 'GIT_ERROR', message: error.message ?? String(err) },
      })
    }
  }

  private async sendCommitGraph(branch: string, maxCommits: number): Promise<void> {
    try {
      const nodes = await this.gitService.getCommitGraph(branch, maxCommits)
      this.panel.postMessage({
        type: 'COMMIT_GRAPH_DATA',
        payload: { nodes, branch },
      })
    } catch (err: unknown) {
      const error = err as Error
      this.panel.postMessage({
        type: 'ERROR',
        payload: { code: 'GRAPH_ERROR', message: error.message ?? String(err) },
      })
    }
  }

  private async sendCommitDetails(hash: string): Promise<void> {
    try {
      const details = await this.gitService.getCommitDetails(hash)
      this.panel.postMessage({
        type: 'COMMIT_DETAILS_DATA',
        payload: { details },
      })
    } catch (err: unknown) {
      const error = err as Error
      this.panel.postMessage({
        type: 'ERROR',
        payload: {
          code: 'COMMIT_DETAILS_ERROR',
          message: error.message ?? String(err),
        },
      })
    }
  }

  private async checkoutBranch(branchName: string): Promise<void> {
    try {
      await this.gitService.checkout(branchName)
      this.panel.postMessage({
        type: 'CHECKOUT_RESULT',
        payload: { success: true },
      })
      // Refresh branch data after checkout
      await this.sendBranchData()
    } catch (err: unknown) {
      const error = err as Error
      const message = error.message ?? String(err)
      vscode.window.showErrorMessage(`BranchLens: Checkout failed — ${message}`)
      this.panel.postMessage({
        type: 'CHECKOUT_RESULT',
        payload: { success: false, error: message },
      })
    }
  }

  private async connectGitHub(): Promise<void> {
    const workspaceRoot = this.gitService.getWorkspaceRoot()
    if (!workspaceRoot) {
      this.panel.postMessage({
        type: 'GITHUB_STATUS',
        payload: { connected: false, error: 'No workspace folder open.' },
      })
      return
    }

    const result = await this.githubService.connect(workspaceRoot)
    this.panel.postMessage({ type: 'GITHUB_STATUS', payload: result })

    if (result.connected) {
      await this.configService.update({ githubEnabled: true })
      await this.sendBranchData()
    }
  }
}

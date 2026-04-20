import * as vscode from 'vscode'
import { CliGitAdapter } from './cliGitAdapter'
import { detectBaseBranch } from './baseDetector'
import { VscodeGitAdapter } from './vscodeGitAdapter'
import type { BranchSummary, CommitDetails, CommitNode } from './gitTypes'
import type { ConfigService } from '../config/configService'

const AHEAD_BEHIND_BATCH_SIZE = 10

export class GitService {
  private cliAdapter: CliGitAdapter | undefined
  private vscodeGitAdapter: VscodeGitAdapter | undefined
  private workspaceRoot: string | undefined

  initialize(context: vscode.ExtensionContext, configService: ConfigService): void {
    void context
    void configService
    this.vscodeGitAdapter = new VscodeGitAdapter()
    const vscodeGitReady = this.vscodeGitAdapter.tryInitialize()
    const repoRoot = vscodeGitReady
      ? this.vscodeGitAdapter.getRepository()?.rootUri.fsPath
      : undefined

    const folders = vscode.workspace.workspaceFolders
    const folderRoot = folders?.[0]?.uri.fsPath
    this.workspaceRoot = repoRoot ?? folderRoot
    if (!this.workspaceRoot) return
    this.cliAdapter = new CliGitAdapter(this.workspaceRoot)
  }

  getWorkspaceRoot(): string | undefined {
    return this.workspaceRoot
  }

  async getBranchSummaries(
    configuredBase: string,
    showRemotes: boolean,
  ): Promise<BranchSummary[]> {
    if (!this.cliAdapter || !this.workspaceRoot) return []

    const [branches, currentBranch, baseBranch] = await Promise.all([
      this.cliAdapter.listBranches(showRemotes),
      this.getCurrentBranch(),
      detectBaseBranch(this.workspaceRoot, configuredBase),
    ])

    // Run ahead/behind in batches of AHEAD_BEHIND_BATCH_SIZE
    const summaries: BranchSummary[] = []
    for (let i = 0; i < branches.length; i += AHEAD_BEHIND_BATCH_SIZE) {
      const batch = branches.slice(i, i + AHEAD_BEHIND_BATCH_SIZE)
      const results = await Promise.all(
        batch.map(async b => {
          const branchRef = b.isRemote ? b.name : b.name
          const { ahead, behind } = await this.cliAdapter!.getAheadBehind(
            baseBranch,
            branchRef,
          )
          const summary: BranchSummary = {
            name: b.name,
            isLocal: b.isLocal,
            isRemote: b.isRemote,
            isCurrent: b.name === currentBranch,
            aheadCount: ahead,
            behindCount: behind,
            lastCommitHash: b.lastCommitHash,
            lastCommitMessage: b.lastCommitMessage,
            lastCommitTime: b.lastCommitTime,
            lastCommitAuthor: b.lastCommitAuthor,
            lastCommitAuthorEmail: b.lastCommitAuthorEmail,
            baseBranch,
          }
          return summary
        }),
      )
      summaries.push(...results)
    }

    summaries.sort((a, b) => b.lastCommitTime - a.lastCommitTime)
    return summaries
  }

  async getCommitGraph(branch: string, maxCommits: number): Promise<CommitNode[]> {
    if (!this.cliAdapter) return []
    return this.cliAdapter.getCommitGraph(branch, maxCommits)
  }

  async getCommitDetails(hash: string): Promise<CommitDetails> {
    if (!this.cliAdapter) {
      throw new Error('Git not initialized')
    }

    return this.cliAdapter.getCommitDetails(hash)
  }

  async getCurrentUserEmail(): Promise<string | undefined> {
    if (!this.cliAdapter) return undefined
    return this.cliAdapter.getUserEmail()
  }

  private async getCurrentBranch(): Promise<string> {
    const branchFromApi = this.vscodeGitAdapter?.getCurrentBranch()
    if (branchFromApi) return branchFromApi
    if (!this.cliAdapter) return ''
    return this.cliAdapter.getCurrentBranch()
  }

  async checkout(branchName: string): Promise<void> {
    if (!this.cliAdapter) throw new Error('Git not initialized')
    const localName = branchName.startsWith('origin/')
      ? branchName.replace('origin/', '')
      : branchName
    await this.cliAdapter.checkout(localName)
  }
}

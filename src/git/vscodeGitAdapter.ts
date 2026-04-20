import * as vscode from 'vscode'
import type { RawBranchRef } from './gitTypes'

interface GitExtensionAPI {
  getAPI(version: number): GitAPI
}

interface GitAPI {
  repositories: GitRepository[]
  onDidOpenRepository: vscode.Event<GitRepository>
}

interface GitRepository {
  rootUri: vscode.Uri
  state: {
    HEAD?: { name?: string }
    refs: GitRef[]
  }
}

interface GitRef {
  name?: string
  commit?: string
  type: number // 0=Head, 1=RemoteHead, 2=Tag
}

export class VscodeGitAdapter {
  private api: GitAPI | undefined

  tryInitialize(): boolean {
    try {
      const ext = vscode.extensions.getExtension<GitExtensionAPI>('vscode.git')
      if (!ext || !ext.isActive) return false
      this.api = ext.exports.getAPI(1)
      return true
    } catch {
      return false
    }
  }

  getRepository(): GitRepository | undefined {
    return this.api?.repositories[0]
  }

  getCurrentBranch(): string {
    return this.getRepository()?.state.HEAD?.name ?? ''
  }

  listBranches(includeRemotes: boolean): RawBranchRef[] | undefined {
    const repo = this.getRepository()
    if (!repo) return undefined

    const refs = repo.state.refs.filter(r => {
      if (r.type === 0) return true
      if (r.type === 1 && includeRemotes) return true
      return false
    })

    return refs
      .filter(r => r.name && r.commit)
      .map(r => ({
        name: r.name!,
        isLocal: r.type === 0,
        isRemote: r.type === 1,
        lastCommitHash: r.commit!,
        lastCommitMessage: '',
        lastCommitTime: 0,
        lastCommitAuthor: '',
        lastCommitAuthorEmail: '',
      }))
  }
}

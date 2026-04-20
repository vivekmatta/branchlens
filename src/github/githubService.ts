import { execFile } from 'child_process'
import { promisify } from 'util'
import { AuthProvider } from './authProvider'
import { GraphQLClient } from './graphqlClient'
import type { BranchSummary } from '../git/gitTypes'

const execFileAsync = promisify(execFile)

async function detectOwnerRepo(cwd: string): Promise<{ owner: string; repo: string } | null> {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['remote', 'get-url', 'origin'],
      { cwd },
    )
    const url = stdout.trim()
    const match =
      url.match(/github\.com[:/]([^/]+)\/([^/.]+)(?:\.git)?$/) ??
      url.match(/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/)
    if (match) return { owner: match[1], repo: match[2] }
  } catch {
    // not a GitHub remote
  }
  return null
}

export class GitHubService {
  private authProvider = new AuthProvider()
  private graphqlClient: GraphQLClient | undefined
  private ownerRepo: { owner: string; repo: string } | undefined

  async connect(workspaceRoot: string): Promise<{ connected: boolean; login?: string; error?: string }> {
    const coords = await detectOwnerRepo(workspaceRoot)
    if (!coords) {
      return { connected: false, error: 'No GitHub remote detected on origin.' }
    }

    const session = await this.authProvider.getSession(true)
    if (!session) {
      return { connected: false, error: 'GitHub authentication was cancelled.' }
    }

    this.ownerRepo = coords
    this.graphqlClient = new GraphQLClient(session.accessToken, coords.owner, coords.repo)
    return { connected: true, login: this.authProvider.getLogin() }
  }

  disconnect(): void {
    this.authProvider.clearSession()
    this.graphqlClient = undefined
    this.ownerRepo = undefined
  }

  isConnected(): boolean {
    return this.graphqlClient !== undefined
  }

  getStatus(): { connected: boolean; login?: string } {
    return this.isConnected()
      ? { connected: true, login: this.authProvider.getLogin() }
      : { connected: false }
  }

  async enrichBranches(
    branches: BranchSummary[],
    onPartial: (branch: BranchSummary) => void,
  ): Promise<void> {
    if (!this.graphqlClient) return

    const localBranchNames = branches.filter(b => b.isLocal).map(b => b.name)
    const prMap = await this.graphqlClient.fetchPRsForBranches(localBranchNames)

    const uniqueShas = [...new Set(branches.map(b => b.lastCommitHash))]
    const ciMap = await this.graphqlClient.fetchCIStatus(uniqueShas)

    for (const branch of branches) {
      const pr = prMap.get(branch.name)
      const ci = ciMap.get(branch.lastCommitHash)
      if (pr || ci) {
        const enriched: BranchSummary = { ...branch, pr, ciStatus: ci }
        onPartial(enriched)
      }
    }
  }

  async tryAutoConnect(workspaceRoot: string): Promise<boolean> {
    const coords = await detectOwnerRepo(workspaceRoot)
    if (!coords) return false

    const session = await this.authProvider.getSession(false)
    if (!session) return false

    this.ownerRepo = coords
    this.graphqlClient = new GraphQLClient(session.accessToken, coords.owner, coords.repo)
    return true
  }
}

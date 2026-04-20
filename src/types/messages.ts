import type { BranchSummary, CommitDetails, CommitNode } from '../git/gitTypes'
import type { BranchLensConfig } from '../config/configService'

// Webview → Extension
export type WebviewMessage =
  | { type: 'REQUEST_BRANCH_DATA' }
  | { type: 'REQUEST_COMMIT_GRAPH'; payload: { branch: string; maxCommits: number } }
  | { type: 'REQUEST_COMMIT_DETAILS'; payload: { hash: string } }
  | { type: 'CHECKOUT_BRANCH'; payload: { branchName: string } }
  | { type: 'REQUEST_CONFIG' }
  | { type: 'REQUEST_GITHUB_STATUS' }
  | { type: 'UPDATE_CONFIG'; payload: Partial<BranchLensConfig> }
  | { type: 'REQUEST_GITHUB_CONNECT' }
  | { type: 'REQUEST_GITHUB_DISCONNECT' }
  | { type: 'REQUEST_REFRESH' }

// Extension → Webview
export type ExtensionMessage =
  | {
      type: 'BRANCH_DATA'
      payload: {
        branches: BranchSummary[]
        baseBranch: string
        loading: boolean
        currentUserEmail?: string
      }
    }
  | { type: 'BRANCH_DATA_PARTIAL'; payload: { branch: BranchSummary } }
  | { type: 'COMMIT_GRAPH_DATA'; payload: { nodes: CommitNode[]; branch: string } }
  | { type: 'COMMIT_DETAILS_DATA'; payload: { details: CommitDetails } }
  | { type: 'CHECKOUT_RESULT'; payload: { success: boolean; error?: string } }
  | { type: 'CONFIG_DATA'; payload: BranchLensConfig }
  | { type: 'GITHUB_STATUS'; payload: { connected: boolean; login?: string; error?: string } }
  | { type: 'ERROR'; payload: { code: string; message: string } }

export type { BranchSummary, CommitDetails, CommitNode, BranchLensConfig }

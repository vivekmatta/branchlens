export interface PRSummary {
  number: number
  title: string
  url: string
  state: 'OPEN' | 'MERGED' | 'CLOSED'
  isDraft: boolean
  reviewDecision?: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED'
}

export interface CIStatus {
  state: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'ERROR' | 'UNKNOWN'
  url?: string
}

export interface BranchSummary {
  name: string
  isLocal: boolean
  isRemote: boolean
  isCurrent: boolean
  aheadCount: number
  behindCount: number
  lastCommitHash: string
  lastCommitMessage: string
  lastCommitTime: number
  lastCommitAuthor: string
  lastCommitAuthorEmail: string
  pr?: PRSummary
  ciStatus?: CIStatus
  baseBranch: string
}

export interface CommitNode {
  hash: string
  parentHashes: string[]
  message: string
  author: string
  authorEmail: string
  time: number
  branches: string[]
}

export interface CommitFileChange {
  path: string
  additions: number
  deletions: number
}

export interface CommitDetails {
  hash: string
  shortHash: string
  message: string
  author: string
  authorEmail: string
  authoredTime: number
  committedTime: number
  parentHashes: string[]
  branches: string[]
  changedFiles: CommitFileChange[]
  diffPreview: string[]
}

export interface BranchLensConfig {
  baseBranch: string
  stalenessThresholdDays: number
  maxCommitsGraph: number
  showRemoteBranches: boolean
  githubEnabled: boolean
}

export type BranchFilterPreset = 'all' | 'mine' | 'active' | 'has-pr' | 'stale'

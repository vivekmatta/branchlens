import { graphql } from '@octokit/graphql'
import type { PRSummary, CIStatus } from '../git/gitTypes'

interface PRNode {
  number: number
  title: string
  url: string
  state: 'OPEN' | 'MERGED' | 'CLOSED'
  isDraft: boolean
  reviewDecision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null
}

interface CheckSuiteNode {
  conclusion: string | null
  status: string
  url: string
}

export class GraphQLClient {
  private client: typeof graphql

  constructor(
    token: string,
    private owner: string,
    private repo: string,
  ) {
    this.client = graphql.defaults({
      headers: { authorization: `token ${token}` },
    })
  }

  async fetchPRsForBranches(
    branchNames: string[],
  ): Promise<Map<string, PRSummary>> {
    const result = new Map<string, PRSummary>()
    const BATCH = 20

    for (let i = 0; i < branchNames.length; i += BATCH) {
      const batch = branchNames.slice(i, i + BATCH)
      const aliases = batch
        .map(
          (name, idx) =>
            `b${idx}: pullRequests(headRefName: "${name.replace(/"/g, '')}", first: 1, states: [OPEN, MERGED, CLOSED]) {
              nodes {
                number title url state isDraft
                reviewDecision
              }
            }`,
        )
        .join('\n')

      const query = `
        query {
          repository(owner: "${this.owner}", name: "${this.repo}") {
            ${aliases}
          }
        }
      `

      try {
        const data = (await this.client(query)) as {
          repository: Record<string, { nodes: PRNode[] }>
        }
        batch.forEach((name, idx) => {
          const nodes = data.repository[`b${idx}`]?.nodes
          if (nodes && nodes.length > 0) {
            const pr = nodes[0]
            result.set(name, {
              number: pr.number,
              title: pr.title,
              url: pr.url,
              state: pr.state,
              isDraft: pr.isDraft,
              reviewDecision: pr.reviewDecision ?? undefined,
            })
          }
        })
      } catch {
        // partial failure is acceptable
      }
    }

    return result
  }

  async fetchCIStatus(
    commitShas: string[],
  ): Promise<Map<string, CIStatus>> {
    const result = new Map<string, CIStatus>()
    const BATCH = 20

    for (let i = 0; i < commitShas.length; i += BATCH) {
      const batch = commitShas.slice(i, i + BATCH)
      const aliases = batch
        .map(
          (sha, idx) =>
            `c${idx}: object(oid: "${sha}") {
              ... on Commit {
                checkSuites(first: 5) {
                  nodes { conclusion status url }
                }
              }
            }`,
        )
        .join('\n')

      const query = `
        query {
          repository(owner: "${this.owner}", name: "${this.repo}") {
            ${aliases}
          }
        }
      `

      try {
        const data = (await this.client(query)) as {
          repository: Record<string, { checkSuites?: { nodes: CheckSuiteNode[] } }>
        }
        batch.forEach((sha, idx) => {
          const nodes = data.repository[`c${idx}`]?.checkSuites?.nodes
          if (!nodes || nodes.length === 0) {
            result.set(sha, { state: 'UNKNOWN' })
            return
          }
          const conclusions = nodes.map(n => n.conclusion?.toUpperCase() ?? n.status)
          let state: CIStatus['state'] = 'UNKNOWN'
          if (conclusions.some(c => c === 'FAILURE' || c === 'ERROR' || c === 'TIMED_OUT')) {
            state = 'FAILURE'
          } else if (conclusions.some(c => c === 'IN_PROGRESS' || c === 'QUEUED')) {
            state = 'PENDING'
          } else if (conclusions.every(c => c === 'SUCCESS')) {
            state = 'SUCCESS'
          }
          result.set(sha, { state, url: nodes[0]?.url })
        })
      } catch {
        // partial failure acceptable
      }
    }

    return result
  }
}

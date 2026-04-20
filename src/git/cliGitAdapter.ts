import { execFile } from 'child_process'
import { promisify } from 'util'
import type {
  CommitDetails,
  CommitFileChange,
  RawBranchRef,
  CommitNode,
} from './gitTypes'

const execFileAsync = promisify(execFile)

async function gitExec(args: string[], cwd: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', args, {
      cwd,
      maxBuffer: 50 * 1024 * 1024,
    })
    return stdout
  } catch (err: unknown) {
    const error = err as { stderr?: string; message?: string }
    throw new Error(error.stderr || error.message || String(err))
  }
}

const FOR_EACH_REF_FORMAT = [
  '%(refname)',
  '%(objectname:short)',
  '%(subject)',
  '%(authordate:unix)',
  '%(authorname)',
  '%(authoremail)',
].join('%00')

export class CliGitAdapter {
  constructor(private readonly workspaceRoot: string) {}

  async getUserEmail(): Promise<string | undefined> {
    try {
      const value = await gitExec(
        ['config', '--get', 'user.email'],
        this.workspaceRoot,
      )
      return value.trim() || undefined
    } catch {
      return undefined
    }
  }

  async listBranches(includeRemotes: boolean): Promise<RawBranchRef[]> {
    const refs = ['refs/heads']
    if (includeRemotes) refs.push('refs/remotes')

    const raw = await gitExec(
      ['for-each-ref', `--format=${FOR_EACH_REF_FORMAT}`, '--sort=-authordate', ...refs],
      this.workspaceRoot,
    )

    const results: RawBranchRef[] = []
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue
      const parts = line.split('\x00')
      if (parts.length < 6) continue

      const [refname, hash, subject, unixTime, authorName, authorEmail] = parts
      const isLocal = refname.startsWith('refs/heads/')
      const isRemote = refname.startsWith('refs/remotes/')

      if (isRemote && refname.includes('/HEAD')) continue

      let name = refname
      if (isLocal) name = refname.replace('refs/heads/', '')
      else if (isRemote) name = refname.replace('refs/remotes/', '')

      results.push({
        name,
        isLocal,
        isRemote,
        lastCommitHash: hash.trim(),
        lastCommitMessage: subject.trim(),
        lastCommitTime: parseInt(unixTime.trim(), 10) * 1000,
        lastCommitAuthor: authorName.trim(),
        lastCommitAuthorEmail: authorEmail.trim().replace(/^<|>$/g, ''),
      })
    }
    return results
  }

  async getCurrentBranch(): Promise<string> {
    try {
      return (await gitExec(['symbolic-ref', '--short', 'HEAD'], this.workspaceRoot)).trim()
    } catch {
      return ''
    }
  }

  async getAheadBehind(
    base: string,
    branch: string,
  ): Promise<{ ahead: number; behind: number }> {
    try {
      const output = await gitExec(
        ['rev-list', '--left-right', '--count', `${base}...${branch}`],
        this.workspaceRoot,
      )
      const [behind, ahead] = output.trim().split(/\s+/).map(Number)
      return {
        ahead: isNaN(ahead) ? 0 : ahead,
        behind: isNaN(behind) ? 0 : behind,
      }
    } catch {
      return { ahead: 0, behind: 0 }
    }
  }

  async getCommitGraph(branch: string, maxCommits: number): Promise<CommitNode[]> {
    const format = ['%H', '%P', '%s', '%an', '%ae', '%at'].join('%x00')
    const raw = await gitExec(
      ['log', '--topo-order', `--format=${format}`, `-n`, String(maxCommits), branch],
      this.workspaceRoot,
    )

    const nodeMap = new Map<string, CommitNode>()
    const nodes: CommitNode[] = []

    for (const line of raw.split('\n')) {
      if (!line.trim()) continue
      const parts = line.split('\x00')
      if (parts.length < 6) continue
      const [hash, parents, message, author, authorEmail, unixTime] = parts
      const node: CommitNode = {
        hash: hash.trim(),
        parentHashes: parents.trim() ? parents.trim().split(' ') : [],
        message: message.trim(),
        author: author.trim(),
        authorEmail: authorEmail.trim(),
        time: parseInt(unixTime.trim(), 10) * 1000,
        branches: [],
      }
      nodeMap.set(node.hash, node)
      nodes.push(node)
    }

    // Annotate nodes with branch refs that point to them
    try {
      const refs = await gitExec(
        ['for-each-ref', '--format=%(objectname:short) %(refname:short)', 'refs/heads', 'refs/remotes'],
        this.workspaceRoot,
      )
      for (const line of refs.split('\n')) {
        const [shortHash, ...refParts] = line.trim().split(' ')
        const refName = refParts.join(' ')
        if (!shortHash || !refName) continue
        for (const node of nodes) {
          if (node.hash.startsWith(shortHash)) {
            node.branches.push(refName)
            break
          }
        }
      }
    } catch {
      // branch annotation is best-effort
    }

    return nodes
  }

  async getCommitDetails(hash: string): Promise<CommitDetails> {
    const format = [
      '%H',
      '%P',
      '%s',
      '%an',
      '%ae',
      '%at',
      '%ct',
      '%D',
    ].join('%x00')

    const raw = await gitExec(
      ['show', '--no-patch', `--format=${format}`, hash],
      this.workspaceRoot,
    )
    const parts = raw.trim().split('\x00')
    if (parts.length < 8) {
      throw new Error(`Unable to load commit details for ${hash}`)
    }

    const [fullHash, parents, message, author, authorEmail, authoredAt, committedAt, refs] =
      parts

    const changedFiles = await this.getCommitFileChanges(fullHash.trim())
    const diffPreview = await this.getCommitDiffPreview(fullHash.trim())

    return {
      hash: fullHash.trim(),
      shortHash: fullHash.trim().slice(0, 7),
      message: message.trim(),
      author: author.trim(),
      authorEmail: authorEmail.trim(),
      authoredTime: parseInt(authoredAt.trim(), 10) * 1000,
      committedTime: parseInt(committedAt.trim(), 10) * 1000,
      parentHashes: parents.trim() ? parents.trim().split(' ') : [],
      branches: this.parseRefNames(refs),
      changedFiles,
      diffPreview,
    }
  }

  private async getCommitFileChanges(hash: string): Promise<CommitFileChange[]> {
    const raw = await gitExec(
      ['show', '--numstat', '--format=', '--no-renames', hash],
      this.workspaceRoot,
    )

    return raw
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const [additions, deletions, ...pathParts] = line.split('\t')
        return {
          path: pathParts.join('\t'),
          additions: additions === '-' ? 0 : parseInt(additions, 10) || 0,
          deletions: deletions === '-' ? 0 : parseInt(deletions, 10) || 0,
        }
      })
      .filter(change => change.path)
  }

  private async getCommitDiffPreview(hash: string): Promise<string[]> {
    const raw = await gitExec(
      ['show', '--format=', '--unified=3', '--no-ext-diff', '--no-color', hash],
      this.workspaceRoot,
    )

    return raw
      .split('\n')
      .slice(0, 120)
      .map(line => line.replace(/\r/g, ''))
  }

  private parseRefNames(rawRefs: string): string[] {
    return rawRefs
      .split(',')
      .map(ref => ref.trim())
      .filter(Boolean)
      .map(ref =>
        ref
          .replace(/^HEAD -> /, '')
          .replace(/^tag: /, '')
          .replace(/^origin\//, 'origin/'),
      )
      .filter(ref => !ref.startsWith('tag:'))
  }

  async checkout(branchName: string): Promise<void> {
    await gitExec(['checkout', branchName], this.workspaceRoot)
  }
}

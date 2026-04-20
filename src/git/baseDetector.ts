import { execFile } from 'child_process'
import { promisify } from 'util'
import {
  chooseFallbackBaseBranch,
  normalizeDetectedBaseBranch,
} from './baseDetectorUtils'

const execFileAsync = promisify(execFile)

async function gitExec(args: string[], cwd: string): Promise<string> {
  const { stdout } = await execFileAsync('git', args, { cwd })
  return stdout.trim()
}

export async function detectBaseBranch(
  workspaceRoot: string,
  configuredBase?: string,
): Promise<string> {
  if (configuredBase && configuredBase.trim()) {
    return configuredBase.trim()
  }

  try {
    const ref = await gitExec(
      ['symbolic-ref', 'refs/remotes/origin/HEAD'],
      workspaceRoot,
    )
    if (ref) {
      return normalizeDetectedBaseBranch(ref)
    }
  } catch {
    // fall through
  }

  const detectedRefs: string[] = []
  for (const candidate of ['main', 'master', 'develop', 'trunk']) {
    try {
      await gitExec(
        ['rev-parse', '--verify', `origin/${candidate}`],
        workspaceRoot,
      )
      detectedRefs.push(candidate)
    } catch {
      // keep trying
    }
  }

  return chooseFallbackBaseBranch(detectedRefs)
}

const FALLBACK_BASE_BRANCHES = ['main', 'master', 'develop', 'trunk']

export function normalizeDetectedBaseBranch(ref: string): string {
  return ref.replace(/^refs\/remotes\/origin\//, '').trim()
}

export function chooseFallbackBaseBranch(existingRefs: string[]): string {
  for (const candidate of FALLBACK_BASE_BRANCHES) {
    if (existingRefs.includes(candidate) || existingRefs.includes(`origin/${candidate}`)) {
      return candidate
    }
  }

  return 'main'
}

import {
  chooseFallbackBaseBranch,
  normalizeDetectedBaseBranch,
} from './baseDetectorUtils'

declare const describe: (name: string, fn: () => void) => void
declare const it: (name: string, fn: () => void) => void
declare const expect: (value: unknown) => { toBe: (expected: unknown) => void }

describe('baseDetectorUtils', () => {
  it('normalizes origin HEAD refs into branch names', () => {
    expect(normalizeDetectedBaseBranch('refs/remotes/origin/main')).toBe('main')
    expect(normalizeDetectedBaseBranch('refs/remotes/origin/develop')).toBe(
      'develop',
    )
  })

  it('prefers main-like fallback branches in order', () => {
    expect(chooseFallbackBaseBranch(['origin/master', 'origin/develop'])).toBe(
      'master',
    )
    expect(chooseFallbackBaseBranch(['origin/trunk'])).toBe('trunk')
    expect(chooseFallbackBaseBranch([])).toBe('main')
  })
})

import { useState, useEffect, useCallback } from 'react'
import { postMessage } from '../vscodeApi'
import { useVSCodeAnyMessage } from './useVSCodeMessage'
import type { BranchSummary } from '../types'

interface BranchDataState {
  branches: BranchSummary[]
  baseBranch: string
  loading: boolean
  error: string | null
  currentUserEmail?: string
}

interface UseBranchDataReturn extends BranchDataState {
  refresh: () => void
}

export function useBranchData(): UseBranchDataReturn {
  const [state, setState] = useState<BranchDataState>({
    branches: [],
    baseBranch: 'main',
    loading: true,
    error: null,
    currentUserEmail: undefined,
  })

  const refresh = useCallback(() => {
    setState(s => ({ ...s, loading: true, error: null }))
    postMessage({ type: 'REQUEST_BRANCH_DATA' })
  }, [])

  useEffect(() => {
    postMessage({ type: 'REQUEST_BRANCH_DATA' })
  }, [])

  useVSCodeAnyMessage(
    (msg: { type: string; payload?: unknown }) => {
      if (msg.type === 'BRANCH_DATA') {
        const payload = msg.payload as {
          branches: BranchSummary[]
          baseBranch: string
          loading: boolean
          currentUserEmail?: string
        }
        setState({
          branches: payload.branches,
          baseBranch: payload.baseBranch,
          loading: payload.loading,
          error: null,
          currentUserEmail: payload.currentUserEmail,
        })
      } else if (msg.type === 'BRANCH_DATA_PARTIAL') {
        const { branch } = msg.payload as { branch: BranchSummary }
        setState(s => ({
          ...s,
          branches: s.branches.map(b => (b.name === branch.name ? branch : b)),
        }))
      } else if (msg.type === 'ERROR') {
        const { message } = msg.payload as { message: string }
        setState(s => ({ ...s, loading: false, error: message }))
      }
    },
    [],
  )

  return { ...state, refresh }
}

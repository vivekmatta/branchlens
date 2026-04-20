import { useState, useEffect } from 'react'
import { postMessage } from '../vscodeApi'
import { useVSCodeMessage } from './useVSCodeMessage'
import type { BranchLensConfig } from '../types'

const DEFAULT_CONFIG: BranchLensConfig = {
  baseBranch: '',
  stalenessThresholdDays: 30,
  maxCommitsGraph: 500,
  showRemoteBranches: true,
  githubEnabled: false,
}

export function useConfig(): {
  config: BranchLensConfig
  updateConfig: (patch: Partial<BranchLensConfig>) => void
} {
  const [config, setConfig] = useState<BranchLensConfig>(DEFAULT_CONFIG)

  useEffect(() => {
    postMessage({ type: 'REQUEST_CONFIG' })
  }, [])

  useVSCodeMessage<{ type: 'CONFIG_DATA'; payload: BranchLensConfig }>(
    'CONFIG_DATA',
    msg => setConfig(msg.payload),
  )

  const updateConfig = (patch: Partial<BranchLensConfig>) => {
    postMessage({ type: 'UPDATE_CONFIG', payload: patch })
  }

  return { config, updateConfig }
}

import { useEffect, useMemo, useState } from 'react'
import { useBranchData } from '../../hooks/useBranchData'
import { useConfig } from '../../hooks/useConfig'
import { useVSCodeMessage } from '../../hooks/useVSCodeMessage'
import { postMessage } from '../../vscodeApi'
import type { BranchFilterPreset, BranchLensConfig } from '../../types'
import { BranchTable } from './BranchTable'
import { FilterBar } from './FilterBar'

export function Dashboard({ onOpenGraph }: { onOpenGraph: (branch: string) => void }) {
  const { branches, baseBranch, currentUserEmail, loading, error, refresh } = useBranchData()
  const { config, updateConfig } = useConfig()
  const [search, setSearch] = useState('')
  const [preset, setPreset] = useState<BranchFilterPreset>('all')
  const [ghStatus, setGhStatus] = useState<{ connected: boolean; login?: string }>({
    connected: false,
  })

  useVSCodeMessage<{ type: 'GITHUB_STATUS'; payload: typeof ghStatus }>(
    'GITHUB_STATUS',
    msg => setGhStatus(msg.payload),
  )
  useVSCodeMessage<{ type: 'CONFIG_DATA'; payload: BranchLensConfig }>(
    'CONFIG_DATA',
    msg => {
      if (!msg.payload.githubEnabled) {
        setGhStatus({ connected: false })
      }
    },
  )

  useEffect(() => {
    postMessage({ type: 'REQUEST_GITHUB_STATUS' })
  }, [])

  const stats = useMemo(() => {
    const staleCutoff =
      Date.now() - config.stalenessThresholdDays * 24 * 60 * 60 * 1000
    return {
      total: branches.length,
      local: branches.filter(branch => branch.isLocal).length,
      remote: branches.filter(branch => branch.isRemote && !branch.isLocal).length,
      stale: branches.filter(branch => branch.lastCommitTime < staleCutoff).length,
      prs: branches.filter(branch => branch.pr).length,
    }
  }, [branches, config.stalenessThresholdDays])

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--vscode-editor-background)]">
      <header
        className="border-b border-[var(--vscode-panel-border)] px-4 py-3"
        style={{ background: 'var(--vscode-sideBar-background)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--vscode-descriptionForeground)]">
              BranchLens
            </div>
            <h1 className="mt-1 text-[22px] font-semibold">Branch Dashboard</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--vscode-descriptionForeground)]">
              <span>{stats.total} branches</span>
              <span>•</span>
              <span>
                base{' '}
                <span className="font-mono text-[var(--vscode-textLink-foreground)]">
                  {baseBranch || 'main'}
                </span>
              </span>
              {ghStatus.connected ? (
                <>
                  <span>•</span>
                  <span>GitHub connected{ghStatus.login ? ` as ${ghStatus.login}` : ''}</span>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <StatPill label="Local" value={stats.local} />
            <StatPill label="Remote" value={stats.remote} />
            <StatPill label="Stale" value={stats.stale} />
            <StatPill label="PRs" value={stats.prs} />
          </div>
        </div>
      </header>

      <FilterBar
        globalFilter={search}
        onGlobalFilterChange={setSearch}
        preset={preset}
        onPresetChange={setPreset}
        onRefresh={refresh}
        loading={loading}
        githubEnabled={ghStatus.connected}
        onConnectGitHub={() => postMessage({ type: 'REQUEST_GITHUB_CONNECT' })}
        showRemoteBranches={config.showRemoteBranches}
        onToggleRemoteBranches={() =>
          updateConfig({ showRemoteBranches: !config.showRemoteBranches })
        }
      />

      {error ? (
        <div
          className="mx-4 mb-4 rounded border px-3 py-2 text-[12px]"
          style={{
            borderColor: 'var(--vscode-errorForeground)',
            background: 'color-mix(in srgb, var(--vscode-errorForeground) 8%, transparent)',
            color: 'var(--vscode-errorForeground)',
          }}
        >
          {error}
        </div>
      ) : null}

      {preset === 'mine' && !currentUserEmail ? (
        <div
          className="mx-4 mb-3 rounded border px-3 py-2 text-[12px]"
          style={{
            borderColor: 'var(--vscode-panel-border)',
            background: 'var(--vscode-editorWidget-background)',
            color: 'var(--vscode-descriptionForeground)',
          }}
        >
          “My Branches” uses your local Git email. Set `git config user.email`
          for this repository to enable the filter.
        </div>
      ) : null}

      <div className="min-h-0 flex-1 px-4 pb-4">
        <div className="flex h-full min-h-0 flex-col overflow-hidden rounded border border-[var(--vscode-panel-border)] bg-[var(--vscode-editor-background)]">
          <BranchTable
            branches={branches}
            globalFilter={search}
            preset={preset}
            stalenessThresholdDays={config.stalenessThresholdDays}
            onOpenGraph={onOpenGraph}
            currentUserEmail={currentUserEmail}
          />
        </div>
      </div>
    </div>
  )
}

function StatPill({ label, value }: { label: string; value: number }) {
  return (
    <div
      className="rounded border px-2.5 py-1.5 text-[11px]"
      style={{
        borderColor: 'var(--vscode-panel-border)',
        background: 'var(--vscode-editorWidget-background)',
      }}
    >
      <span className="text-[var(--vscode-descriptionForeground)]">{label}</span>{' '}
      <span className="font-semibold text-[var(--vscode-editor-foreground)]">
        {value}
      </span>
    </div>
  )
}

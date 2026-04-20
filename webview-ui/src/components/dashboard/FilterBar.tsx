import type { BranchFilterPreset } from '../../types'

interface FilterBarProps {
  globalFilter: string
  onGlobalFilterChange: (v: string) => void
  preset: BranchFilterPreset
  onPresetChange: (p: BranchFilterPreset) => void
  onRefresh: () => void
  loading: boolean
  githubEnabled: boolean
  onConnectGitHub: () => void
  showRemoteBranches: boolean
  onToggleRemoteBranches: () => void
}

const PRESETS: { key: BranchFilterPreset; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'mine', label: 'Mine' },
  { key: 'active', label: 'Active' },
  { key: 'has-pr', label: 'Has PR' },
  { key: 'stale', label: 'Stale' },
]

export function FilterBar({
  globalFilter,
  onGlobalFilterChange,
  preset,
  onPresetChange,
  onRefresh,
  loading,
  githubEnabled,
  onConnectGitHub,
  showRemoteBranches,
  onToggleRemoteBranches,
}: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <input
        type="search"
        placeholder="Search branches…"
        value={globalFilter}
        onChange={e => onGlobalFilterChange(e.target.value)}
        className="h-8 min-w-[220px] rounded border border-[var(--vscode-input-border)] bg-[var(--vscode-input-background)] px-3 text-[12px] text-[var(--vscode-input-foreground)] outline-none placeholder:text-[var(--vscode-input-placeholderForeground)] focus:border-[var(--vscode-focusBorder)]"
      />

      <div className="flex flex-wrap gap-1">
        {PRESETS.map(p => (
          <button
            key={p.key}
            onClick={() => onPresetChange(p.key)}
            disabled={p.key === 'has-pr' && !githubEnabled}
            title={
              p.key === 'has-pr' && !githubEnabled
                ? 'Connect GitHub to use this filter'
                : undefined
            }
            className="rounded-full border px-3 py-1 text-[11px] font-medium"
            style={{
              cursor:
                p.key === 'has-pr' && !githubEnabled ? 'not-allowed' : 'pointer',
              borderColor:
                preset === p.key
                  ? 'var(--vscode-button-background)'
                  : 'var(--vscode-panel-border)',
              background:
                preset === p.key
                  ? 'var(--vscode-button-background)'
                  : 'var(--vscode-editor-background)',
              color:
                preset === p.key
                  ? 'var(--vscode-button-foreground)'
                  : 'var(--vscode-editor-foreground)',
              opacity: p.key === 'has-pr' && !githubEnabled ? 0.45 : 1,
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <button
        onClick={onToggleRemoteBranches}
        className="rounded border px-2.5 py-1 text-[11px]"
        style={{
          borderColor: 'var(--vscode-panel-border)',
          background: showRemoteBranches
            ? 'var(--vscode-list-inactiveSelectionBackground)'
            : 'var(--vscode-editor-background)',
          color: 'var(--vscode-editor-foreground)',
        }}
      >
        {showRemoteBranches ? 'Showing local + remote' : 'Showing local only'}
      </button>

      <div className="flex-1" />

      {!githubEnabled ? (
        <button
          onClick={onConnectGitHub}
          className="rounded border px-3 py-1.5 text-[11px]"
          style={{
            borderColor: 'var(--vscode-panel-border)',
            background: 'transparent',
            color: 'var(--vscode-textLink-foreground)',
          }}
        >
          Connect GitHub
        </button>
      ) : null}

      <button
        onClick={onRefresh}
        disabled={loading}
        title="Refresh"
        className="rounded border px-3 py-1.5 text-[11px]"
        style={{
          borderColor: 'var(--vscode-panel-border)',
          background: 'transparent',
          color: 'var(--vscode-editor-foreground)',
          cursor: loading ? 'wait' : 'pointer',
          opacity: loading ? 0.6 : 1,
        }}
      >
        Refresh
      </button>
    </div>
  )
}

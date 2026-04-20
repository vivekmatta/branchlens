interface AheadBehindBarProps {
  ahead: number
  behind: number
  maxValue: number
}

const BAR_MAX_PX = 80

export function AheadBehindBar({ ahead, behind, maxValue }: AheadBehindBarProps) {
  const scale = maxValue > 0 ? BAR_MAX_PX / maxValue : 1
  const aheadPx = Math.max(ahead > 0 ? 4 : 0, Math.round(ahead * scale))
  const behindPx = Math.max(behind > 0 ? 4 : 0, Math.round(behind * scale))

  return (
    <div className="flex min-w-[116px] items-center gap-2">
      <div
        className="flex h-2 w-20 overflow-hidden rounded-full"
        style={{ background: 'var(--vscode-editorWidget-border)' }}
      >
        {behind > 0 && (
          <div
            title={`${behind} behind`}
            style={{
              width: behindPx,
              background: 'var(--vscode-errorForeground)',
              opacity: 0.75,
            }}
          />
        )}
        {ahead > 0 && (
          <div
            title={`${ahead} ahead`}
            style={{
              width: aheadPx,
              background: '#3fb950',
              opacity: 0.85,
            }}
          />
        )}
        {ahead === 0 && behind === 0 ? (
          <div
            title="Up to date"
            style={{
              width: '100%',
              background: 'var(--vscode-descriptionForeground)',
              opacity: 0.25,
            }}
          />
        ) : null}
      </div>
      <span
        className="whitespace-nowrap text-[11px]"
        style={{ color: 'var(--vscode-descriptionForeground)' }}
      >
        <span style={{ color: '#3fb950' }}>+{ahead}</span> /{' '}
        <span style={{ color: 'var(--vscode-errorForeground)' }}>-{behind}</span>
      </span>
    </div>
  )
}

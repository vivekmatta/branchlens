interface GraphToolbarProps {
  branch: string
  commitCount: number
  onBack: () => void
}

export function GraphToolbar({ branch, commitCount, onBack }: GraphToolbarProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '10px 16px',
        borderBottom: '1px solid var(--vscode-panel-border)',
        background: 'var(--vscode-editor-background)',
      }}
    >
      <button
        onClick={onBack}
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--vscode-textLink-foreground)',
          cursor: 'pointer',
          padding: '2px 4px',
          fontSize: 13,
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        ← Back
      </button>
      <span style={{ color: 'var(--vscode-panel-border)' }}>|</span>
      <span style={{ fontWeight: 600, fontSize: 13 }}>Commit Graph</span>
      <span
        style={{
          fontFamily: 'var(--vscode-editor-font-family)',
          fontSize: 12,
          padding: '1px 6px',
          background: 'var(--vscode-badge-background)',
          color: 'var(--vscode-badge-foreground)',
          borderRadius: 3,
        }}
      >
        {branch}
      </span>
      <span style={{ fontSize: 11, color: 'var(--vscode-descriptionForeground)' }}>
        {commitCount} commit{commitCount !== 1 ? 's' : ''}
      </span>
    </div>
  )
}

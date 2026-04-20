import { type NodeProps } from '@xyflow/react'
import { formatDistanceToNow } from 'date-fns'
import type { CommitNode as CommitNodeData } from '../../types'

export function CommitNodeComponent({
  data,
  selected,
}: NodeProps) {
  const commit = (data as { commit: CommitNodeData }).commit
  const isBranchHead = commit.branches.length > 0

  return (
    <div
      style={{
        background: selected
          ? 'var(--vscode-list-activeSelectionBackground)'
          : isBranchHead
          ? 'var(--vscode-badge-background)'
          : 'var(--vscode-editor-background)',
        border: `1px solid ${
          commit.branches.length > 0
            ? '#3fb950'
            : selected
            ? 'var(--vscode-focusBorder)'
            : 'var(--vscode-panel-border)'
        }`,
        borderRadius: 4,
        padding: '6px 10px',
        minWidth: 200,
        maxWidth: 260,
        fontSize: 11,
        cursor: 'default',
      }}
    >
      {isBranchHead && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 4 }}>
          {commit.branches.map((b: string) => (
            <span
              key={b}
              style={{
                fontSize: 9,
                padding: '0 5px',
                borderRadius: 8,
                background: '#3fb950',
                color: '#000',
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              {b}
            </span>
          ))}
        </div>
      )}
      <div
        style={{
          fontFamily: 'var(--vscode-editor-font-family)',
          fontSize: 10,
          color: 'var(--vscode-descriptionForeground)',
          marginBottom: 3,
        }}
      >
        {String(commit.hash).slice(0, 7)}
      </div>
      <div
        style={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          fontWeight: 500,
          color: 'var(--vscode-editor-foreground)',
        }}
        title={String(commit.message)}
      >
        {String(commit.message)}
      </div>
      <div
        style={{
          fontSize: 10,
          color: 'var(--vscode-descriptionForeground)',
          marginTop: 2,
          display: 'flex',
          gap: 6,
        }}
      >
        <span>{String(commit.author)}</span>
        <span>·</span>
        <span>
          {formatDistanceToNow(new Date(Number(commit.time)), { addSuffix: true })}
        </span>
      </div>
    </div>
  )
}

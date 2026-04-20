import { type ColumnDef, createColumnHelper } from '@tanstack/react-table'
import { formatDistanceToNow } from 'date-fns'
import { AheadBehindBar } from './AheadBehindBar'
import { StalenessChip } from './StalenessChip'
import { PRStatusBadge } from './PRStatusBadge'
import type { BranchSummary } from '../../types'

const helper = createColumnHelper<BranchSummary>()

function BranchNameCell({ branch }: { branch: BranchSummary }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
      {branch.isCurrent && (
        <span
          title="Current branch"
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: '#3fb950',
            flexShrink: 0,
          }}
        />
      )}
      <span
        style={{
          fontFamily: 'var(--vscode-editor-font-family)',
          fontSize: 12,
          fontWeight: branch.isCurrent ? 700 : 400,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
        title={branch.name}
      >
        {branch.name}
      </span>
      {branch.isRemote && !branch.isLocal && (
        <span
          style={{
            fontSize: 9,
            padding: '0 4px',
            borderRadius: 3,
            background: 'var(--vscode-badge-background)',
            color: 'var(--vscode-badge-foreground)',
            flexShrink: 0,
          }}
        >
          remote
        </span>
      )}
    </div>
  )
}

export function buildColumns(
  maxAheadBehind: number,
  stalenessThresholdDays: number,
  onOpenGraph: (branch: string) => void,
): ColumnDef<BranchSummary, unknown>[] {
  return [
    helper.accessor('name', {
      header: 'Branch',
      size: 280,
      cell: ({ row }) => <BranchNameCell branch={row.original} />,
    }) as ColumnDef<BranchSummary, unknown>,

    helper.accessor('aheadCount', {
      header: 'Ahead',
      size: 72,
      cell: ({ getValue }) => (
        <span className="text-[12px] font-medium text-[#3fb950]">+{getValue()}</span>
      ),
    }) as ColumnDef<BranchSummary, unknown>,

    helper.accessor('behindCount', {
      header: 'Behind',
      size: 72,
      cell: ({ getValue }) => (
        <span
          className="text-[12px] font-medium"
          style={{ color: 'var(--vscode-errorForeground)' }}
        >
          -{getValue()}
        </span>
      ),
    }) as ColumnDef<BranchSummary, unknown>,

    helper.display({
      id: 'aheadBehind',
      header: 'Relative',
      size: 156,
      cell: ({ row }) => (
        <button
          onClick={event => {
            event.stopPropagation()
            onOpenGraph(row.original.name)
          }}
          title="View commit graph"
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'flex' }}
        >
          <AheadBehindBar
            ahead={row.original.aheadCount}
            behind={row.original.behindCount}
            maxValue={maxAheadBehind}
          />
        </button>
      ),
    }) as ColumnDef<BranchSummary, unknown>,

    helper.accessor('lastCommitTime', {
      header: 'Last Commit',
      size: 132,
      cell: ({ getValue }) => {
        const t = getValue()
        if (!t) return '—'
        return (
          <span
            title={new Date(t).toLocaleString()}
            style={{ fontSize: 12, color: 'var(--vscode-descriptionForeground)', whiteSpace: 'nowrap' }}
          >
            {formatDistanceToNow(new Date(t), { addSuffix: true })}
          </span>
        )
      },
      sortingFn: 'datetime',
    }) as ColumnDef<BranchSummary, unknown>,

    helper.accessor('lastCommitAuthor', {
      header: 'Author',
      size: 148,
      cell: ({ getValue }) => (
        <span
          style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          title={getValue()}
        >
          {getValue()}
        </span>
      ),
    }) as ColumnDef<BranchSummary, unknown>,

    helper.display({
      id: 'pr',
      header: 'PR / CI',
      size: 152,
      cell: ({ row }) => (
        <PRStatusBadge pr={row.original.pr} ci={row.original.ciStatus} />
      ),
    }) as ColumnDef<BranchSummary, unknown>,

    helper.display({
      id: 'staleness',
      header: 'Stale',
      size: 72,
      cell: ({ row }) => (
        <StalenessChip
          lastCommitTime={row.original.lastCommitTime}
          thresholdDays={stalenessThresholdDays}
        />
      ),
    }) as ColumnDef<BranchSummary, unknown>,

  ]
}

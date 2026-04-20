import { useMemo, useRef, useState } from 'react'
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import { buildColumns } from './columns'
import type { BranchFilterPreset, BranchSummary } from '../../types'

interface BranchTableProps {
  branches: BranchSummary[]
  globalFilter: string
  preset: BranchFilterPreset
  stalenessThresholdDays: number
  onOpenGraph: (branch: string) => void
  currentUserEmail?: string
}

function applyPreset(
  branches: BranchSummary[],
  preset: BranchFilterPreset,
  stalenessThresholdDays: number,
  userEmail?: string,
): BranchSummary[] {
  const cutoff = Date.now() - stalenessThresholdDays * 24 * 60 * 60 * 1000

  switch (preset) {
    case 'mine':
      return branches.filter(branch => userEmail && branch.lastCommitAuthorEmail === userEmail)
    case 'active':
      return branches.filter(branch => branch.lastCommitTime >= cutoff)
    case 'has-pr':
      return branches.filter(branch => branch.pr !== undefined)
    case 'stale':
      return branches.filter(branch => branch.lastCommitTime < cutoff)
    default:
      return branches
  }
}

export function BranchTable({
  branches,
  globalFilter,
  preset,
  stalenessThresholdDays,
  onOpenGraph,
  currentUserEmail,
}: BranchTableProps) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'behindCount', desc: true },
    { id: 'lastCommitTime', desc: true },
  ])

  const filteredByPreset = useMemo(
    () =>
      applyPreset(branches, preset, stalenessThresholdDays, currentUserEmail),
    [branches, preset, stalenessThresholdDays, currentUserEmail],
  )

  const filteredBranches = useMemo(() => {
    if (!globalFilter.trim()) return filteredByPreset

    const query = globalFilter.trim().toLowerCase()
    return filteredByPreset.filter(branch => {
      const prText = branch.pr ? `${branch.pr.number} ${branch.pr.title}`.toLowerCase() : ''
      return (
        branch.name.toLowerCase().includes(query) ||
        branch.lastCommitAuthor.toLowerCase().includes(query) ||
        branch.lastCommitMessage.toLowerCase().includes(query) ||
        prText.includes(query)
      )
    })
  }, [filteredByPreset, globalFilter])

  const maxAheadBehind = useMemo(
    () =>
      Math.max(
        1,
        ...filteredBranches.map(branch =>
          Math.max(branch.aheadCount, branch.behindCount),
        ),
      ),
    [filteredBranches],
  )

  const columns = useMemo(
    () =>
      buildColumns(
        maxAheadBehind,
        stalenessThresholdDays,
        onOpenGraph,
      ),
    [maxAheadBehind, stalenessThresholdDays, onOpenGraph],
  )

  const table = useReactTable({
    data: filteredBranches,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  const { rows } = table.getRowModel()
  const parentRef = useRef<HTMLDivElement>(null)

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 42,
    overscan: 10,
  })

  const virtualItems = virtualizer.getVirtualItems()
  const totalHeight = virtualizer.getTotalSize()

  return (
    <div ref={parentRef} style={{ flex: 1, overflow: 'auto' }}>
      <table className="w-full table-fixed border-collapse text-[13px]">
        <thead
          className="sticky top-0 z-10"
          style={{
            background: 'var(--vscode-editor-background)',
            borderBottom: '1px solid var(--vscode-panel-border)',
          }}
        >
          {table.getHeaderGroups().map(headerGroup => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map(header => (
                <th
                  key={header.id}
                  style={{
                    width: header.getSize(),
                    padding: '8px 12px',
                    textAlign: 'left',
                    fontWeight: 600,
                    fontSize: 11,
                    color: 'var(--vscode-descriptionForeground)',
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                    cursor: header.column.getCanSort() ? 'pointer' : 'default',
                    userSelect: 'none',
                    whiteSpace: 'nowrap',
                  }}
                  onClick={header.column.getToggleSortingHandler()}
                >
                  {flexRender(header.column.columnDef.header, header.getContext())}
                  {header.column.getIsSorted() === 'asc' && ' ↑'}
                  {header.column.getIsSorted() === 'desc' && ' ↓'}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {virtualItems.length > 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                style={{ height: virtualItems[0].start, padding: 0, border: 'none' }}
              />
            </tr>
          ) : null}

          {virtualItems.map(virtualRow => {
            const row = rows[virtualRow.index]

            return (
              <tr
                key={row.id}
                onClick={() => onOpenGraph(row.original.name)}
                style={{
                  background: row.original.isCurrent
                    ? 'var(--vscode-list-activeSelectionBackground)'
                    : undefined,
                  transition: 'background 0.1s',
                  cursor: 'pointer',
                }}
                onMouseEnter={event => {
                  if (!row.original.isCurrent) {
                    event.currentTarget.style.background =
                      'var(--vscode-list-hoverBackground)'
                  }
                }}
                onMouseLeave={event => {
                  if (!row.original.isCurrent) {
                    event.currentTarget.style.background = ''
                  }
                }}
              >
                {row.getVisibleCells().map(cell => (
                  <td
                    key={cell.id}
                    style={{
                      padding: '8px 12px',
                      borderBottom: '1px solid var(--vscode-panel-border)',
                      overflow: 'hidden',
                      width: cell.column.getSize(),
                      maxWidth: cell.column.getSize(),
                    }}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            )
          })}

          {virtualItems.length > 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                style={{
                  height:
                    totalHeight - (virtualItems[virtualItems.length - 1]?.end ?? 0),
                  padding: 0,
                  border: 'none',
                }}
              />
            </tr>
          ) : null}

          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                style={{
                  padding: '32px',
                  textAlign: 'center',
                  color: 'var(--vscode-descriptionForeground)',
                }}
              >
                No branches match the current filters.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  )
}

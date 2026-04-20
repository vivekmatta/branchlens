import type { PRSummary, CIStatus } from '../../types'

// Ghost-border style: outline-variant at 15% opacity, no solid borders
const PR: Record<PRSummary['state'], { bg: string; color: string; outline: string; label: string }> = {
  OPEN:   { bg: 'rgba(0,122,204,0.12)',  color: '#9fcaff',  outline: 'rgba(159,202,255,0.2)', label: 'Open'   },
  MERGED: { bg: 'rgba(53,53,53,0.6)',    color: '#c0c7d3',  outline: 'rgba(64,71,81,0.15)',   label: 'Merged' },
  CLOSED: { bg: 'rgba(147,0,10,0.2)',    color: '#ffb4ab',  outline: 'rgba(255,180,171,0.2)', label: 'Closed' },
}

const CI: Record<CIStatus['state'], { icon: string; color: string; spin?: boolean }> = {
  SUCCESS: { icon: 'check_circle', color: '#9fcaff' },
  FAILURE: { icon: 'cancel',       color: '#ffb4ab' },
  PENDING: { icon: 'sync',         color: '#ffb784', spin: true },
  ERROR:   { icon: 'error',        color: '#ffb4ab' },
  UNKNOWN: { icon: 'help',         color: 'rgba(192,199,211,0.5)' },
}

export function PRStatusBadge({ pr, ci }: { pr?: PRSummary; ci?: CIStatus }) {
  if (!pr && !ci)
    return <span style={{ color: 'var(--vscode-descriptionForeground)', fontSize: 11 }}>—</span>

  return (
    <div className="flex items-center gap-2">
      {pr && (() => {
        const s = PR[pr.state]
        return (
          <span
            className="inline-flex items-center text-[10px] font-medium px-1.5 py-0.5 rounded"
            style={{ background: s.bg, color: s.color, outline: `1px solid ${s.outline}` }}
            title={`${pr.isDraft ? '[Draft] ' : ''}${pr.title}`}
          >
            {pr.isDraft ? 'Draft' : `${s.label} #${pr.number}`}
          </span>
        )
      })()}
      {ci && (() => {
        const c = CI[ci.state]
        return (
          <span
            className={`material-symbols-outlined filled text-[14px] ${c.spin ? 'spin' : ''}`}
            style={{ color: c.color }}
            title={`CI: ${ci.state}`}
          >
            {c.icon}
          </span>
        )
      })()}
    </div>
  )
}

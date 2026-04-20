import { differenceInDays } from 'date-fns'

interface StalenessChipProps {
  lastCommitTime: number
  thresholdDays?: number
}

export function StalenessChip({ lastCommitTime, thresholdDays = 30 }: StalenessChipProps) {
  if (!lastCommitTime) return null
  const days = differenceInDays(new Date(), new Date(lastCommitTime))

  if (days < thresholdDays) return null

  const isVeryStale = days >= thresholdDays * 2
  const color = isVeryStale ? 'var(--vscode-errorForeground)' : '#e8a11d'
  const bg = isVeryStale ? 'rgba(255,0,0,0.12)' : 'rgba(232,161,29,0.15)'
  const label = days >= 365 ? `${Math.floor(days / 365)}y` : `${days}d`

  return (
    <span
      title={`Last commit ${days} days ago`}
      className="inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold"
      style={{ background: bg, color, borderColor: color, letterSpacing: '0.02em' }}
    >
      {label}
    </span>
  )
}

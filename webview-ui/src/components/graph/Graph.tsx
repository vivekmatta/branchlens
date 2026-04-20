import { format } from 'date-fns'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { useVSCodeMessage } from '../../hooks/useVSCodeMessage'
import type { CommitDetails, CommitNode } from '../../types'
import { postMessage } from '../../vscodeApi'

interface GraphProps {
  branch: string
  onBack: () => void
  onSelectBranch: (branch: string) => void
}

type GraphTweaks = {
  compactRows: boolean
  showLaneStrips: boolean
  animateEdges: boolean
}

type Lane = {
  key: string
  label: string
  color: string
  bg: string
  col: number
}

type PositionedCommit = {
  node: CommitNode
  laneKey: string
  col: number
  row: number
}

type EdgeShape = {
  id: string
  d: string
  color: string
  isCross: boolean
}

const COLORS = [
  '#9fcaff',
  '#ffb784',
  '#7dd3a8',
  '#d2a8ff',
  '#f2cc60',
  '#7ee7ff',
]

const SURFACE = {
  bg: '#131313',
  low: '#1b1b1c',
  ctr: '#202020',
  high: '#2a2a2a',
  highest: '#353535',
  lowest: '#0e0e0e',
  border: '#404751',
  muted: '#8a919d',
  text: '#e5e2e1',
  subtle: '#c0c7d3',
}

const DOT_D = 26
const DOT_R = DOT_D / 2
const CANVAS_WIDTH = 720
const ROW_TOP = 52
const ROW_GAP = 84
const ROW_GAP_COMPACT = 68
const LANE_START_X = 52
const LANE_GAP = 112

function stripOriginPrefix(name: string): string {
  return name.replace(/^origin\//, '')
}

function normalizeBranchName(name: string): string {
  return stripOriginPrefix(name.replace(/^HEAD -> /, '').trim())
}

function buildLaneColor(index: number): { color: string; bg: string } {
  const color = COLORS[index % COLORS.length]
  const rgb = color
    .replace('#', '')
    .match(/.{1,2}/g)
    ?.map(chunk => parseInt(chunk, 16))
  const bg = rgb
    ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.10)`
    : 'rgba(159,202,255,0.10)'

  return { color, bg }
}

function deriveBranchRefs(nodes: CommitNode[], selectedBranch: string): string[] {
  const preferred = normalizeBranchName(selectedBranch)
  const seen = new Set<string>()
  const refs: string[] = []

  if (preferred) {
    seen.add(preferred)
    refs.push(preferred)
  }

  for (const node of nodes) {
    for (const ref of node.branches) {
      const normalized = normalizeBranchName(ref)
      if (!normalized || seen.has(normalized)) continue
      seen.add(normalized)
      refs.push(normalized)
    }
  }

  return refs.slice(0, 6)
}

function inferLaneMap(nodes: CommitNode[], branch: string): Lane[] {
  const refs = deriveBranchRefs(nodes, branch)
  const ordered = refs.sort((a, b) => {
    const aScore = a === normalizeBranchName(branch) ? -2 : a === 'main' ? -1 : 0
    const bScore = b === normalizeBranchName(branch) ? -2 : b === 'main' ? -1 : 0
    if (aScore !== bScore) return aScore - bScore
    return a.localeCompare(b)
  })

  return ordered.map((ref, index) => {
    const { color, bg } = buildLaneColor(index)
    return {
      key: ref,
      label: ref,
      color,
      bg,
      col: index,
    }
  })
}

function getNodeDirectLane(node: CommitNode, lanes: Lane[]): string | undefined {
  for (const branchRef of node.branches) {
    const normalized = normalizeBranchName(branchRef)
    if (lanes.some(lane => lane.key === normalized)) {
      return normalized
    }
  }
  return undefined
}

function buildPositionedCommits(nodes: CommitNode[], lanes: Lane[]): PositionedCommit[] {
  const laneByHash = new Map<string, string>()
  const laneByKey = new Map(lanes.map(lane => [lane.key, lane]))

  for (const node of nodes) {
    const directLane = getNodeDirectLane(node, lanes)
    if (directLane) {
      laneByHash.set(node.hash, directLane)
      continue
    }

    const childLane = nodes.find(candidate =>
      candidate.parentHashes.includes(node.hash) && laneByHash.has(candidate.hash),
    )
    if (childLane) {
      laneByHash.set(node.hash, laneByHash.get(childLane.hash)!)
      continue
    }

    laneByHash.set(node.hash, lanes[0]?.key ?? 'main')
  }

  return nodes.map((node, index) => {
    const laneKey = laneByHash.get(node.hash) ?? lanes[0]?.key ?? 'main'
    return {
      node,
      laneKey,
      col: laneByKey.get(laneKey)?.col ?? 0,
      row: index,
    }
  })
}

function buildEdges(positioned: PositionedCommit[], lanes: Lane[], rowHeight: number): EdgeShape[] {
  const byHash = new Map(positioned.map(item => [item.node.hash, item]))
  const laneByKey = new Map(lanes.map(lane => [lane.key, lane]))

  const cx = (col: number) => LANE_START_X + col * LANE_GAP
  const cy = (row: number) => ROW_TOP + row * rowHeight

  const edges: EdgeShape[] = []
  for (const item of positioned) {
    for (const parentHash of item.node.parentHashes) {
      const parent = byHash.get(parentHash)
      if (!parent) continue

      const fromX = cx(item.col)
      const fromY = cy(item.row)
      const toX = cx(parent.col)
      const toY = cy(parent.row)
      const isCross = item.laneKey !== parent.laneKey

      const d =
        item.col === parent.col
          ? `M ${fromX} ${fromY} L ${toX} ${toY}`
          : `M ${fromX} ${fromY} C ${fromX} ${fromY + (toY - fromY) * 0.55} ${toX} ${
              fromY + (toY - fromY) * 0.55
            } ${toX} ${toY}`

      edges.push({
        id: `${item.node.hash}-${parentHash}`,
        d,
        color: laneByKey.get(isCross ? item.laneKey : parent.laneKey)?.color ?? COLORS[0],
        isCross,
      })
    }
  }

  return edges
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function cardWidth(col: number): number {
  return [286, 252, 236, 236, 236, 236][col] ?? 236
}

function diffLineStyle(line: string): CSSProperties {
  if (line.startsWith('+')) {
    return { background: 'rgba(34,197,94,0.08)', color: '#22c55e' }
  }
  if (line.startsWith('-')) {
    return { background: 'rgba(239,68,68,0.08)', color: '#ef4444' }
  }
  return { background: 'transparent', color: SURFACE.subtle }
}

function iconButtonStyle(active = false): CSSProperties {
  return {
    background: active ? SURFACE.high : 'none',
    border: 'none',
    cursor: 'pointer',
    color: active ? SURFACE.text : SURFACE.subtle,
    padding: 5,
    borderRadius: 3,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  }
}

function IconButton({
  icon,
  title,
  active,
  onClick,
}: {
  icon: string
  title: string
  active?: boolean
  onClick?: () => void
}) {
  return (
    <button onClick={onClick} title={title} style={iconButtonStyle(active)}>
      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
        {icon}
      </span>
    </button>
  )
}

export function Graph({ branch, onBack, onSelectBranch }: GraphProps) {
  const [nodes, setNodes] = useState<CommitNode[]>([])
  const [detailsByHash, setDetailsByHash] = useState<Record<string, CommitDetails>>({})
  const [selectedHash, setSelectedHash] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<'files' | 'diff'>('files')
  const [loading, setLoading] = useState(true)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [activeBranch, setActiveBranch] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [hoveredHash, setHoveredHash] = useState<string | null>(null)
  const [tweaksOpen, setTweaksOpen] = useState(false)
  const [tweaks, setTweaks] = useState<GraphTweaks>({
    compactRows: false,
    showLaneStrips: true,
    animateEdges: true,
  })
  const searchRef = useRef<HTMLInputElement>(null)

  const fetchGraph = useCallback(() => {
    setLoading(true)
    setError(null)
    setDetailsByHash({})
    setSelectedHash(null)
    postMessage({
      type: 'REQUEST_COMMIT_GRAPH',
      payload: { branch, maxCommits: 500 },
    })
  }, [branch])

  useEffect(() => {
    fetchGraph()
  }, [fetchGraph])

  useVSCodeMessage<{
    type: 'COMMIT_GRAPH_DATA'
    payload: { nodes: CommitNode[]; branch: string }
  }>('COMMIT_GRAPH_DATA', message => {
    if (message.payload.branch !== branch) return
    setNodes(message.payload.nodes)
    setSelectedHash(message.payload.nodes[0]?.hash ?? null)
    setLoading(false)
  })

  useVSCodeMessage<{
    type: 'COMMIT_DETAILS_DATA'
    payload: { details: CommitDetails }
  }>('COMMIT_DETAILS_DATA', message => {
    setDetailsByHash(current => ({
      ...current,
      [message.payload.details.hash]: message.payload.details,
    }))
    setDetailsLoading(false)
  })

  useVSCodeMessage<{ type: 'ERROR'; payload: { code: string; message: string } }>(
    'ERROR',
    message => {
      if (message.payload.code === 'COMMIT_DETAILS_ERROR') {
        setDetailsLoading(false)
      } else {
        setError(message.payload.message)
        setLoading(false)
      }
    },
  )

  useEffect(() => {
    if (!selectedHash || detailsByHash[selectedHash]) return
    setDetailsLoading(true)
    setDetailTab('files')
    postMessage({ type: 'REQUEST_COMMIT_DETAILS', payload: { hash: selectedHash } })
  }, [detailsByHash, selectedHash])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'Escape') {
        setSearch('')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const rowHeight = tweaks.compactRows ? ROW_GAP_COMPACT : ROW_GAP
  const lanes = useMemo(() => inferLaneMap(nodes, branch), [nodes, branch])
  const positioned = useMemo(() => buildPositionedCommits(nodes, lanes), [nodes, lanes])
  const edges = useMemo(
    () => buildEdges(positioned, lanes, rowHeight),
    [positioned, lanes, rowHeight],
  )
  const selectedNode = useMemo(
    () => positioned.find(item => item.node.hash === selectedHash)?.node ?? null,
    [positioned, selectedHash],
  )
  const selectedDetails = selectedHash ? detailsByHash[selectedHash] : undefined

  const matchSet = useMemo(() => {
    if (!search.trim()) return null
    const query = search.toLowerCase()
    return new Set(
      positioned
        .filter(item => {
          const branchText = item.node.branches.join(' ').toLowerCase()
          return (
            item.node.message.toLowerCase().includes(query) ||
            item.node.author.toLowerCase().includes(query) ||
            item.node.authorEmail.toLowerCase().includes(query) ||
            item.node.hash.toLowerCase().includes(query) ||
            branchText.includes(query)
          )
        })
        .map(item => item.node.hash),
    )
  }, [positioned, search])

  const canvasHeight = ROW_TOP + Math.max(1, positioned.length - 1) * rowHeight + 120
  const selectedLane = activeBranch ? lanes.find(lane => lane.key === activeBranch) : undefined

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center text-[13px] text-[var(--vscode-descriptionForeground)]">
        Loading commit graph…
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-[13px]">
        <span style={{ color: 'var(--vscode-errorForeground)' }}>{error}</span>
        <button
          onClick={fetchGraph}
          style={{
            color: 'var(--vscode-textLink-foreground)',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: SURFACE.bg,
        color: SURFACE.text,
        overflow: 'hidden',
      }}
    >
      <header
        style={{
          height: 40,
          background: SURFACE.low,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          flexShrink: 0,
          borderBottom: `1px solid ${SURFACE.border}`,
          boxShadow: '0 2px 16px rgba(0,0,0,0.35)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            onClick={onBack}
            style={{
              border: `1px solid ${SURFACE.border}`,
              background: SURFACE.ctr,
              color: SURFACE.subtle,
              borderRadius: 4,
              padding: '4px 8px',
              fontSize: 11,
              cursor: 'pointer',
            }}
          >
            Back
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="4" r="2.5" fill="#9fcaff" />
              <circle cx="4" cy="12" r="2" fill="#ffb784" />
              <circle cx="12" cy="12" r="2" fill="#7dd3a8" />
              <line
                x1="8"
                y1="6.5"
                x2="4"
                y2="10"
                stroke="#9fcaff"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <line
                x1="8"
                y1="6.5"
                x2="12"
                y2="10"
                stroke="#9fcaff"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#9fcaff' }}>
              BranchLens
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: SURFACE.lowest,
              borderRadius: 3,
              padding: '3px 8px',
              gap: 6,
              border: `1px solid ${search ? SURFACE.border : `${SURFACE.border}66`}`,
              width: 260,
            }}
          >
            <span
              className="material-symbols-outlined"
              style={{ fontSize: 14, color: SURFACE.muted, flexShrink: 0 }}
            >
              search
            </span>
            <input
              ref={searchRef}
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search commits, authors… ( / )"
              style={{
                background: 'none',
                border: 'none',
                outline: 'none',
                fontSize: 11,
                color: SURFACE.text,
                width: '100%',
              }}
            />
            {search ? (
              <button
                onClick={() => setSearch('')}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: SURFACE.muted,
                  padding: 0,
                  display: 'flex',
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 13 }}>
                  close
                </span>
              </button>
            ) : null}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <IconButton icon="refresh" title="Refresh" onClick={fetchGraph} />
          <IconButton
            icon="tune"
            title="Tweaks"
            active={tweaksOpen}
            onClick={() => setTweaksOpen(open => !open)}
          />
        </div>
      </header>

      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        <aside
          style={{
            width: 216,
            background: SURFACE.low,
            borderRight: `1px solid ${SURFACE.border}`,
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              padding: '12px 14px 10px',
              borderBottom: `1px solid ${SURFACE.border}44`,
            }}
          >
            <div
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: SURFACE.muted,
                textTransform: 'uppercase',
                letterSpacing: '0.13em',
                marginBottom: 3,
              }}
            >
              Commit Graph
            </div>
            <div style={{ fontSize: 11, color: SURFACE.muted }}>
              {nodes.length} commits · {lanes.length} lanes
            </div>
          </div>

          <div style={{ padding: '4px 6px', flex: 1 }}>
            <div
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: SURFACE.muted,
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                padding: '4px 8px 6px',
              }}
            >
              Filter by Branch
            </div>

            <button
              onClick={() => setActiveBranch(null)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 10px',
                borderRadius: 3,
                marginBottom: 1,
                background: !activeBranch ? SURFACE.high : 'none',
                border: !activeBranch
                  ? `1px solid ${SURFACE.border}55`
                  : '1px solid transparent',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                className="material-symbols-outlined"
                style={{
                  fontSize: 15,
                  color: !activeBranch ? '#9fcaff' : SURFACE.muted,
                }}
              >
                layers
              </span>
              <span
                style={{
                  fontSize: 12,
                  color: !activeBranch ? SURFACE.text : SURFACE.subtle,
                }}
              >
                All branches
              </span>
              <span style={{ marginLeft: 'auto', fontSize: 10, color: SURFACE.muted }}>
                {nodes.length}
              </span>
            </button>

            {lanes.map(lane => {
              const count = positioned.filter(item => item.laneKey === lane.key).length
              const isActive = activeBranch === lane.key
              return (
                <button
                  key={lane.key}
                  onClick={() => setActiveBranch(current => (current === lane.key ? null : lane.key))}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '7px 10px',
                    borderRadius: 3,
                    marginBottom: 1,
                    background: isActive ? SURFACE.high : 'none',
                    borderLeft: isActive ? `2px solid ${lane.color}` : '2px solid transparent',
                    border: isActive
                      ? `1px solid ${lane.color}30`
                      : '1px solid transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: lane.color,
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 11,
                        color: isActive ? SURFACE.text : SURFACE.subtle,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {lane.label}
                    </div>
                    <div style={{ fontSize: 9, color: SURFACE.muted }}>{count} commits</div>
                  </div>
                </button>
              )
            })}
          </div>
        </aside>

        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            background: SURFACE.bg,
          }}
        >
          <div
            style={{
              height: 44,
              background: SURFACE.low,
              borderBottom: `1px solid ${SURFACE.border}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 14px',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 500, color: SURFACE.text }}>
                Repository Graph
              </span>
              <span
                style={{
                  fontSize: 11,
                  background: SURFACE.high,
                  color: SURFACE.subtle,
                  padding: '2px 8px',
                  borderRadius: 3,
                  border: `1px solid ${SURFACE.border}55`,
                }}
              >
                {nodes.length} commits · {lanes.length} branches
              </span>
              {selectedLane ? (
                <span
                  style={{
                    fontSize: 10,
                    background: selectedLane.bg,
                    color: selectedLane.color,
                    padding: '2px 8px',
                    borderRadius: 12,
                    border: `1px solid ${selectedLane.color}35`,
                  }}
                >
                  Highlighting {selectedLane.label}
                </span>
              ) : null}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                background: SURFACE.ctr,
                borderRadius: 4,
                padding: '3px 4px',
                border: `1px solid ${SURFACE.border}55`,
              }}
            >
              <IconButton
                icon="zoom_out"
                title="Zoom out"
                onClick={() => setZoom(value => Math.max(0.4, +(value - 0.1).toFixed(2)))}
              />
              <span
                style={{
                  fontSize: 11,
                  color: SURFACE.muted,
                  minWidth: 38,
                  textAlign: 'center',
                }}
              >
                {Math.round(zoom * 100)}%
              </span>
              <IconButton
                icon="zoom_in"
                title="Zoom in"
                onClick={() => setZoom(value => Math.min(2.5, +(value + 0.1).toFixed(2)))}
              />
              <div
                style={{
                  width: 1,
                  height: 14,
                  background: SURFACE.border,
                  margin: '0 3px',
                }}
              />
              <IconButton icon="fit_screen" title="Reset zoom" onClick={() => setZoom(1)} />
            </div>
          </div>

          <div className="graph-bg" style={{ flex: 1, overflow: 'auto', position: 'relative' }}>
            <div
              style={{
                width: CANVAS_WIDTH * zoom,
                height: canvasHeight * zoom,
                position: 'relative',
                minWidth: '100%',
              }}
            >
              <div
                style={{
                  width: CANVAS_WIDTH,
                  height: canvasHeight,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  position: 'absolute',
                  top: 0,
                  left: 0,
                }}
              >
                <svg
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: CANVAS_WIDTH,
                    height: canvasHeight,
                    pointerEvents: 'none',
                    overflow: 'visible',
                  }}
                >
                  {tweaks.showLaneStrips
                    ? lanes.map(lane => (
                        <rect
                          key={lane.key}
                          x={LANE_START_X + lane.col * LANE_GAP - 3}
                          y={0}
                          width={6}
                          height={canvasHeight}
                          fill={lane.color}
                          opacity={0.06}
                          rx={3}
                        />
                      ))
                    : null}

                  {edges.map((edge, index) => (
                    <path
                      key={edge.id}
                      d={edge.d}
                      stroke={edge.color}
                      strokeWidth={edge.isCross ? 1.8 : 2.2}
                      strokeOpacity={0.75}
                      fill="none"
                      strokeLinecap="round"
                      className={tweaks.animateEdges ? 'edge-path' : undefined}
                      style={
                        tweaks.animateEdges
                          ? {
                              animationDelay: `${index * 0.03}s`,
                              animationFillMode: 'backwards',
                            }
                          : undefined
                      }
                    />
                  ))}

                  {hoveredHash ? (
                    (() => {
                      const hovered = positioned.find(item => item.node.hash === hoveredHash)
                      const lane = hovered
                        ? lanes.find(candidate => candidate.key === hovered.laneKey)
                        : undefined
                      if (!hovered || !lane) return null
                      return (
                        <circle
                          cx={LANE_START_X + hovered.col * LANE_GAP}
                          cy={ROW_TOP + hovered.row * rowHeight}
                          r={DOT_R + 5}
                          fill="none"
                          stroke={lane.color}
                          strokeWidth={1.5}
                          opacity={0.35}
                        />
                      )
                    })()
                  ) : null}
                </svg>

                {positioned.map(item => {
                  const lane = lanes.find(candidate => candidate.key === item.laneKey) ?? lanes[0]
                  const dimmed =
                    (matchSet && !matchSet.has(item.node.hash)) ||
                    (activeBranch && activeBranch !== item.laneKey)
                  const isSelected = item.node.hash === selectedHash
                  const isHovered = item.node.hash === hoveredHash
                  const dotLeft = LANE_START_X + item.col * LANE_GAP - DOT_R
                  const dotTop = ROW_TOP + item.row * rowHeight - DOT_R

                  return (
                    <div
                      key={item.node.hash}
                      onClick={() => setSelectedHash(current => (current === item.node.hash ? null : item.node.hash))}
                      onMouseEnter={() => setHoveredHash(item.node.hash)}
                      onMouseLeave={() => setHoveredHash(current => (current === item.node.hash ? null : current))}
                      className="commit-card"
                      style={{
                        position: 'absolute',
                        left: dotLeft,
                        top: dotTop,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        opacity: dimmed ? 0.22 : 1,
                        transition: 'opacity 0.2s ease',
                        cursor: 'pointer',
                        zIndex: isSelected ? 20 : 10,
                        animationDelay: `${item.row * 0.04}s`,
                        animationFillMode: 'backwards',
                      }}
                    >
                      <div
                        className="commit-dot"
                        style={{
                          width: DOT_D,
                          height: DOT_D,
                          borderRadius: '50%',
                          flexShrink: 0,
                          background: isSelected ? lane.color : SURFACE.low,
                          border: `2.5px solid ${lane.color}`,
                          boxShadow: isSelected
                            ? `0 0 0 4px ${lane.color}22, 0 0 14px ${lane.color}55`
                            : isHovered
                            ? `0 0 0 3px ${lane.color}22`
                            : 'none',
                          transition: 'all 0.18s ease',
                          position: 'relative',
                          zIndex: 2,
                          animationDelay: `${item.row * 0.04}s`,
                          animationFillMode: 'backwards',
                        }}
                      >
                        {!isSelected ? (
                          <div
                            style={{
                              position: 'absolute',
                              inset: 5,
                              borderRadius: '50%',
                              background: lane.color,
                              opacity: 0.75,
                            }}
                          />
                        ) : null}
                      </div>

                      <div
                        style={{
                          width: cardWidth(item.col),
                          background: isSelected ? SURFACE.high : SURFACE.low,
                          border: `1px solid ${
                            isSelected
                              ? `${lane.color}55`
                              : isHovered
                              ? `${SURFACE.border}cc`
                              : `${SURFACE.border}66`
                          }`,
                          borderRadius: 4,
                          padding: '8px 10px',
                          transition: 'all 0.15s ease',
                          boxShadow: isSelected
                            ? `0 4px 24px rgba(0,0,0,0.5), 0 0 0 1px ${lane.color}28`
                            : isHovered
                            ? '0 2px 12px rgba(0,0,0,0.35)'
                            : '0 1px 4px rgba(0,0,0,0.2)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            marginBottom: 5,
                            gap: 4,
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: 3,
                              alignItems: 'center',
                              minWidth: 0,
                            }}
                          >
                            <span
                              style={{
                                fontFamily: 'Consolas,Monaco,monospace',
                                fontSize: 10,
                                background: SURFACE.lowest,
                                color: lane.color,
                                padding: '1px 5px',
                                borderRadius: 2,
                                flexShrink: 0,
                              }}
                            >
                              {item.node.hash.slice(0, 7)}
                            </span>
                            {item.node.branches.slice(0, 2).map(tag => (
                              <span
                                key={tag}
                                style={{
                                  fontSize: 9,
                                  background: lane.bg,
                                  color: lane.color,
                                  padding: '1px 5px',
                                  borderRadius: 2,
                                  border: `1px solid ${lane.color}35`,
                                  fontWeight: 600,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {normalizeBranchName(tag)}
                              </span>
                            ))}
                          </div>
                          <span
                            style={{
                              fontSize: 10,
                              color: SURFACE.muted,
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            {format(item.node.time, 'MMM d')}
                          </span>
                        </div>

                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 500,
                            color: isSelected ? SURFACE.text : SURFACE.subtle,
                            marginBottom: 5,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            lineHeight: 1.4,
                          }}
                          title={item.node.message}
                        >
                          {item.node.message}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <div
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: '50%',
                              background: lane.color,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 7,
                              fontWeight: 700,
                              color: '#fff',
                              flexShrink: 0,
                            }}
                          >
                            {initials(item.node.author)}
                          </div>
                          <span style={{ fontSize: 10, color: SURFACE.muted }}>
                            {item.node.author}
                          </span>
                          <span
                            style={{
                              marginLeft: 'auto',
                              fontSize: 10,
                              color: SURFACE.border,
                              fontWeight: 600,
                            }}
                          >
                            {item.node.parentHashes.length} parent
                            {item.node.parentHashes.length === 1 ? '' : 's'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        <aside
          style={{
            width: 304,
            background: SURFACE.lowest,
            borderLeft: `1px solid ${SURFACE.border}`,
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
          }}
        >
          {!selectedNode ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div style={{ textAlign: 'center', color: SURFACE.muted, padding: 28 }}>
                <span
                  className="material-symbols-outlined"
                  style={{ fontSize: 36, opacity: 0.2, display: 'block', marginBottom: 10 }}
                >
                  commit
                </span>
                <p style={{ fontSize: 12, lineHeight: 1.5 }}>
                  Select a commit
                  <br />
                  to view details
                </p>
              </div>
            </div>
          ) : (
            <>
              <div style={{ padding: '12px 14px', borderBottom: `1px solid ${SURFACE.border}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <span
                    style={{
                      fontFamily: 'Consolas,Monaco,monospace',
                      fontSize: 11,
                      background: SURFACE.high,
                      color: selectedLane?.color ?? COLORS[0],
                      padding: '3px 8px',
                      borderRadius: 3,
                    }}
                  >
                    {selectedNode.hash.slice(0, 7)}
                  </span>
                  <button
                    onClick={() => setSelectedHash(null)}
                    style={{
                      marginLeft: 'auto',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: SURFACE.muted,
                      padding: 2,
                      display: 'flex',
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                      close
                    </span>
                  </button>
                </div>

                <p
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: SURFACE.text,
                    marginBottom: 10,
                    lineHeight: 1.45,
                  }}
                >
                  {selectedNode.message}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: '50%',
                      background: selectedLane?.color ?? COLORS[0],
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#fff',
                    }}
                  >
                    {initials(selectedNode.author)}
                  </div>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 500, color: SURFACE.text }}>
                      {selectedNode.author}
                    </div>
                    <div style={{ fontSize: 10, color: SURFACE.muted }}>
                      {selectedNode.authorEmail}
                    </div>
                  </div>
                </div>

                {selectedDetails ? (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '3px 8px',
                      fontSize: 11,
                    }}
                  >
                    <span style={{ color: SURFACE.muted }}>Authored</span>
                    <span style={{ color: SURFACE.subtle, textAlign: 'right', fontSize: 10 }}>
                      {format(selectedDetails.authoredTime, 'MMM d, yyyy HH:mm')}
                    </span>
                    <span style={{ color: SURFACE.muted }}>Committed</span>
                    <span style={{ color: SURFACE.subtle, textAlign: 'right', fontSize: 10 }}>
                      {format(selectedDetails.committedTime, 'MMM d, yyyy HH:mm')}
                    </span>
                    <span style={{ color: SURFACE.muted }}>Parents</span>
                    <span
                      style={{
                        color: selectedLane?.color ?? COLORS[0],
                        textAlign: 'right',
                        fontFamily: 'Consolas,monospace',
                        fontSize: 10,
                      }}
                    >
                      {selectedDetails.parentHashes.map(hash => hash.slice(0, 7)).join(', ') || 'root'}
                    </span>
                    <span style={{ color: SURFACE.muted }}>Branch</span>
                    <span
                      style={{
                        color: selectedLane?.color ?? COLORS[0],
                        textAlign: 'right',
                        fontSize: 10,
                      }}
                    >
                      {selectedDetails.branches[0]
                        ? normalizeBranchName(selectedDetails.branches[0])
                        : selectedLane?.label ?? 'detached'}
                    </span>
                  </div>
                ) : detailsLoading ? (
                  <div style={{ fontSize: 11, color: SURFACE.muted }}>Loading details…</div>
                ) : null}
              </div>

              <div
                style={{
                  display: 'flex',
                  borderBottom: `1px solid ${SURFACE.border}`,
                  flexShrink: 0,
                }}
              >
                {[
                  ['files', `Files (${selectedDetails?.changedFiles.length ?? 0})`],
                  ['diff', 'Diff'],
                ].map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    onClick={() => setDetailTab(tabKey as 'files' | 'diff')}
                    style={{
                      flex: 1,
                      padding: '8px 0',
                      fontSize: 11,
                      fontWeight: 500,
                      color: detailTab === tabKey ? SURFACE.text : SURFACE.muted,
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      borderBottom: `2px solid ${
                        detailTab === tabKey ? selectedLane?.color ?? COLORS[0] : 'transparent'
                      }`,
                      marginBottom: -1,
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div style={{ flex: 1, overflow: 'auto', padding: 12 }}>
                {detailTab === 'files' ? (
                  selectedDetails ? (
                    <>
                      {selectedDetails.changedFiles.map(file => (
                        <div
                          key={file.path}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '5px 7px',
                            borderRadius: 3,
                            marginBottom: 1,
                          }}
                        >
                          <span
                            className="material-symbols-outlined"
                            style={{ fontSize: 14, color: '#ffb784', flexShrink: 0 }}
                          >
                            description
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              color: SURFACE.subtle,
                              flex: 1,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {file.path}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              color: '#22c55e',
                              fontWeight: 600,
                              flexShrink: 0,
                            }}
                          >
                            +{file.additions}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              color: '#ef4444',
                              fontWeight: 600,
                              flexShrink: 0,
                            }}
                          >
                            -{file.deletions}
                          </span>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div style={{ fontSize: 11, color: SURFACE.muted }}>Loading files…</div>
                  )
                ) : selectedDetails ? (
                  <div
                    style={{
                      background: SURFACE.low,
                      borderRadius: 4,
                      border: `1px solid ${SURFACE.border}`,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        padding: '8px 10px',
                        borderBottom: `1px solid ${SURFACE.border}`,
                        fontSize: 10,
                        color: SURFACE.muted,
                        fontFamily: 'Consolas,monospace',
                      }}
                    >
                      diff --git preview
                    </div>
                    {selectedDetails.diffPreview.length > 0 ? (
                      selectedDetails.diffPreview.map((line, index) => (
                        <div
                          key={`${selectedDetails.hash}-${index}`}
                          style={{
                            display: 'flex',
                            gap: 6,
                            padding: '2px 10px',
                            ...diffLineStyle(line),
                          }}
                        >
                          <span
                            style={{
                              fontSize: 10,
                              fontFamily: 'Consolas,monospace',
                              opacity: 0.75,
                              width: 14,
                              flexShrink: 0,
                            }}
                          >
                            {line.startsWith('+') || line.startsWith('-') ? line[0] : ' '}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              fontFamily: 'Consolas,monospace',
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word',
                            }}
                          >
                            {line}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div style={{ padding: 12, fontSize: 11, color: SURFACE.muted }}>
                        No diff preview available.
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: SURFACE.muted }}>Loading diff…</div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {tweaksOpen ? (
        <div
          style={{
            position: 'fixed',
            bottom: 16,
            right: 16,
            background: SURFACE.high,
            border: `1px solid ${SURFACE.border}`,
            borderRadius: 6,
            padding: 14,
            width: 220,
            zIndex: 1000,
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: SURFACE.text,
              marginBottom: 10,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
            }}
          >
            Tweaks
          </div>

          {[
            ['compactRows', 'Compact row spacing'],
            ['showLaneStrips', 'Show lane strips'],
            ['animateEdges', 'Animate edges'],
          ].map(([key, label]) => (
            <label
              key={key}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                marginBottom: 7,
              }}
            >
              <div
                onClick={() =>
                  setTweaks(current => ({
                    ...current,
                    [key]: !current[key as keyof GraphTweaks],
                  }))
                }
                style={{
                  width: 28,
                  height: 16,
                  borderRadius: 8,
                  background: tweaks[key as keyof GraphTweaks] ? '#9fcaff' : SURFACE.border,
                  position: 'relative',
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: 2,
                    left: tweaks[key as keyof GraphTweaks] ? 14 : 2,
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: '#fff',
                    transition: 'left 0.2s',
                  }}
                />
              </div>
              <span style={{ fontSize: 11, color: SURFACE.subtle }}>{label}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  )
}

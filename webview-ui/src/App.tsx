import { Suspense, lazy, useState } from 'react'
import { Dashboard } from './components/dashboard/Dashboard'

const Graph = lazy(async () => {
  const mod = await import('./components/graph/Graph')
  return { default: mod.Graph }
})

type View = 'list' | 'graph'

export function App() {
  const [view, setView] = useState<View>('graph')
  const [graphBranch, setGraphBranch] = useState('main')

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--vscode-editor-background)] text-[var(--vscode-editor-foreground)]">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header
          className="flex items-center gap-2 border-b border-[var(--vscode-panel-border)] px-4 py-2"
          style={{ background: 'var(--vscode-sideBar-background)' }}
        >
          <ViewTab
            label="Graph"
            active={view === 'graph'}
            onClick={() => setView('graph')}
          />
          <ViewTab
            label="List View"
            active={view === 'list'}
            onClick={() => setView('list')}
          />
          {view === 'graph' ? (
            <span className="ml-2 rounded bg-[var(--vscode-badge-background)] px-2 py-1 font-mono text-[11px] text-[var(--vscode-badge-foreground)]">
              {graphBranch}
            </span>
          ) : null}
        </header>

        {view === 'list' ? (
          <Dashboard
            onOpenGraph={branch => {
              setGraphBranch(branch)
              setView('graph')
            }}
          />
        ) : (
          <Suspense
            fallback={
              <div className="flex flex-1 items-center justify-center text-[13px] text-[var(--vscode-descriptionForeground)]">
                Loading graph…
              </div>
            }
          >
            <Graph
              branch={graphBranch}
              onBack={() => setView('list')}
              onSelectBranch={branch => {
                setGraphBranch(branch)
                setView('graph')
              }}
            />
          </Suspense>
        )}
      </div>
    </div>
  )
}

function ViewTab({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="rounded px-3 py-1.5 text-[12px] font-medium transition-colors"
      style={{
        background: active
          ? 'var(--vscode-button-background)'
          : 'var(--vscode-editor-background)',
        color: active
          ? 'var(--vscode-button-foreground)'
          : 'var(--vscode-editor-foreground)',
        border: `1px solid ${
          active
            ? 'var(--vscode-button-background)'
            : 'var(--vscode-panel-border)'
        }`,
      }}
    >
      {label}
    </button>
  )
}

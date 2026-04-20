# BranchLens

A VS Code extension that shows every Git branch's position relative to a base branch in a clear, fast, sortable **Branch Dashboard** — no account, no telemetry, MIT licensed.

## Features

- **Branch Dashboard** (default view): sortable/filterable table with:
  - Branch name + current branch indicator
  - Ahead/behind count vs base branch (visual bar + numbers)
  - Last commit time, author
  - PR status + CI status (requires optional GitHub connection)
  - Staleness indicator for branches inactive 30+ days
- **Actions**: checkout any branch, filter by All / Mine / Active / Has PR, live search
- **Commit Graph** (drill-down): React Flow + dagre layout, max 500 commits
- **Base branch**: auto-detected from `origin/HEAD`, configurable per workspace
- **Optional GitHub integration**: PR status, CI dots — via VS Code's built-in GitHub auth, no token management needed
- Fully **offline capable** — all git data via local CLI

## Quick Start

```bash
# 1. Install from marketplace (when published)
code --install-extension branchlens

# 2. Open a git repo
# 3. Press Cmd+Shift+B (Mac) or Ctrl+Shift+B (Windows/Linux)
#    or: Command Palette → "BranchLens: Open Branch Dashboard"
```

## Development Setup

### Prerequisites

- Node.js 18+
- VS Code 1.85+

### Install & Build

```bash
# Install dependencies
npm install
cd webview-ui && npm install && cd ..

# Build everything
npm run build
```

### Run in Development

1. Open this folder in VS Code
2. Run `npm run watch` in the terminal (starts both watch modes)
3. Press **F5** to open a new Extension Development Host window
4. In the new window, open a git repo and press **Cmd+Shift+B**

### Debug the Webview

In the Extension Development Host:
- Right-click the webview → **Open WebView Developer Tools**

### Commands

| Command | Description |
|---------|-------------|
| `BranchLens: Open Branch Dashboard` | Open the dashboard (Cmd+Shift+B) |
| `BranchLens: Refresh Branch Data` | Force refresh |
| `BranchLens: Connect to GitHub` | Authenticate for PR/CI status |
| `BranchLens: Set Base Branch` | Override the base branch |

### Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `branchlens.baseBranch` | `""` | Base branch (empty = auto-detect) |
| `branchlens.stalenessThresholdDays` | `30` | Days before "stale" badge appears |
| `branchlens.maxCommitsGraph` | `500` | Max commits in graph view |
| `branchlens.showRemoteBranches` | `true` | Show remote-tracking branches |
| `branchlens.githubEnabled` | `false` | Enable GitHub PR/CI integration |

## Package & Publish

```bash
# Install vsce
npm install -g @vscode/vsce

# Package as .vsix
npm run package
# → branchlens-0.1.0.vsix

# Install locally
code --install-extension branchlens-0.1.0.vsix

# Publish to Marketplace (requires publisher account)
vsce login vivekmatta
vsce publish

# Publish to Open VSX
npx ovsx publish branchlens-0.1.0.vsix -p <token>
```

## Architecture

```
src/               Extension host (Node.js/TypeScript, built with esbuild)
├── extension.ts   Entry point
├── panel.ts       WebviewPanel singleton + CSP/asset URI setup
├── messageRouter  postMessage dispatcher
├── git/           Git data layer (CLI via child_process)
├── github/        Optional GitHub auth + GraphQL (Octokit)
└── config/        Workspace settings wrapper

webview-ui/        React SPA (Vite + Tailwind)
├── App.tsx        Dashboard ↔ Graph view state machine
├── hooks/         useVSCodeMessage, useBranchData, useConfig
└── components/
    ├── dashboard/ BranchTable (TanStack Table + react-virtual)
    └── graph/     React Flow + dagre commit graph
```

Communication between the extension host and webview uses VS Code's `postMessage` API with fully typed discriminated unions in `src/types/messages.ts`.

## License

MIT

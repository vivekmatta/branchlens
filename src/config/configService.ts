import * as vscode from 'vscode'

export interface BranchLensConfig {
  baseBranch: string
  stalenessThresholdDays: number
  maxCommitsGraph: number
  showRemoteBranches: boolean
  githubEnabled: boolean
}

const DEFAULTS: BranchLensConfig = {
  baseBranch: '',
  stalenessThresholdDays: 30,
  maxCommitsGraph: 500,
  showRemoteBranches: true,
  githubEnabled: false,
}

type ChangeListener = (config: BranchLensConfig) => void

export class ConfigService {
  private listeners: ChangeListener[] = []
  private disposable: vscode.Disposable | undefined

  initialize(context: vscode.ExtensionContext): void {
    this.disposable = vscode.workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('branchlens')) {
        const config = this.get()
        this.listeners.forEach(l => l(config))
      }
    })
    context.subscriptions.push(this.disposable)
  }

  get(): BranchLensConfig {
    const cfg = vscode.workspace.getConfiguration('branchlens')
    return {
      baseBranch: cfg.get<string>('baseBranch', DEFAULTS.baseBranch),
      stalenessThresholdDays: cfg.get<number>(
        'stalenessThresholdDays',
        DEFAULTS.stalenessThresholdDays,
      ),
      maxCommitsGraph: cfg.get<number>('maxCommitsGraph', DEFAULTS.maxCommitsGraph),
      showRemoteBranches: cfg.get<boolean>(
        'showRemoteBranches',
        DEFAULTS.showRemoteBranches,
      ),
      githubEnabled: cfg.get<boolean>('githubEnabled', DEFAULTS.githubEnabled),
    }
  }

  async update(patch: Partial<BranchLensConfig>): Promise<void> {
    const cfg = vscode.workspace.getConfiguration('branchlens')
    for (const [key, value] of Object.entries(patch)) {
      await cfg.update(key, value, vscode.ConfigurationTarget.Workspace)
    }
  }

  onChange(listener: ChangeListener): vscode.Disposable {
    this.listeners.push(listener)
    return new vscode.Disposable(() => {
      this.listeners = this.listeners.filter(l => l !== listener)
    })
  }
}

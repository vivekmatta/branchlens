declare const jest: {
  fn: <T extends (...args: never[]) => unknown = (...args: never[]) => unknown>(
    implementation?: T,
  ) => T & {
    mockReturnValue(value: unknown): unknown
    mockResolvedValue(value: unknown): unknown
  }
}

const workspace = {
  getConfiguration: jest.fn().mockReturnValue({
    get: jest.fn((key: string, defaultVal: unknown) => defaultVal),
    update: jest.fn().mockResolvedValue(undefined),
  }),
  onDidChangeConfiguration: jest.fn().mockReturnValue({ dispose: jest.fn() }),
  workspaceFolders: [{ uri: { fsPath: '/tmp/test-repo' } }],
}

const window = {
  showInformationMessage: jest.fn(),
  showErrorMessage: jest.fn(),
  showInputBox: jest.fn(),
  activeTextEditor: undefined,
  createWebviewPanel: jest.fn(),
}

const authentication = {
  getSession: jest.fn(),
}

const extensions = {
  getExtension: jest.fn(),
}

const commands = {
  registerCommand: jest.fn().mockReturnValue({ dispose: jest.fn() }),
  executeCommand: jest.fn(),
}

const Uri = {
  file: jest.fn((p: string) => ({ fsPath: p, toString: () => `file://${p}` })),
  joinPath: jest.fn((...parts: string[]) => ({ fsPath: parts.join('/') })),
}

const Disposable = class {
  constructor(private fn: () => void) {}
  dispose() { this.fn() }
}

const ConfigurationTarget = { Workspace: 2, Global: 1, WorkspaceFolder: 3 }
const ViewColumn = { One: 1, Two: 2, Three: 3 }
const EventEmitter = class {
  fire(_data: unknown) {}
  event = (_listener: unknown) => ({ dispose: jest.fn() })
}

export {
  workspace,
  window,
  authentication,
  extensions,
  commands,
  Uri,
  Disposable,
  ConfigurationTarget,
  ViewColumn,
  EventEmitter,
}

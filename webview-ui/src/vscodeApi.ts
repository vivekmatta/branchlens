interface VSCodeAPI {
  postMessage(message: unknown): void
  getState(): unknown
  setState(state: unknown): void
}

declare function acquireVsCodeApi(): VSCodeAPI

let _api: VSCodeAPI | undefined

function getVSCodeApi(): VSCodeAPI {
  if (!_api) {
    if (typeof acquireVsCodeApi !== 'undefined') {
      _api = acquireVsCodeApi()
    } else {
      // Dev/test stub
      _api = {
        postMessage: (msg) => console.log('[vscode] postMessage', msg),
        getState: () => undefined,
        setState: () => {},
      }
    }
  }
  return _api
}

export function postMessage(message: unknown): void {
  getVSCodeApi().postMessage(message)
}

export function getState<T>(): T | undefined {
  return getVSCodeApi().getState() as T | undefined
}

export function setState(state: unknown): void {
  getVSCodeApi().setState(state)
}

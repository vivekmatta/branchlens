import * as vscode from 'vscode'

const GITHUB_SCOPES = ['repo', 'read:user']

export class AuthProvider {
  private session: vscode.AuthenticationSession | undefined

  async getSession(createIfNone = false): Promise<vscode.AuthenticationSession | undefined> {
    try {
      this.session = await vscode.authentication.getSession('github', GITHUB_SCOPES, {
        createIfNone,
      })
      return this.session
    } catch {
      this.session = undefined
      return undefined
    }
  }

  async isAuthenticated(): Promise<boolean> {
    if (this.session) return true
    const session = await this.getSession(false)
    return session !== undefined
  }

  getToken(): string | undefined {
    return this.session?.accessToken
  }

  getLogin(): string | undefined {
    return this.session?.account.label
  }

  clearSession(): void {
    this.session = undefined
  }
}

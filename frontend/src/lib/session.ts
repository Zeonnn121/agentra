import type { Role, SessionUser } from '../types'

const TOKEN_KEY = 'agentra.accessToken'
const USER_KEY = 'agentra.sessionUser'

const ROLES: Role[] = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'MANAGER', 'EMPLOYEE']

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as string[]).includes(value)
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function getSessionUser(): SessionUser | null {
  try {
    const raw = window.localStorage.getItem(USER_KEY)
    if (!raw) return null

    const parsed = JSON.parse(raw) as Partial<SessionUser>
    if (!isRole(parsed.role)) return null

    return {
      userId: typeof parsed.userId === 'string' ? parsed.userId : null,
      companyId: typeof parsed.companyId === 'string' ? parsed.companyId : null,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Account',
      email: typeof parsed.email === 'string' ? parsed.email : '',
      role: parsed.role,
      department: typeof parsed.department === 'string' ? parsed.department : null,
      oauthProvider: typeof parsed.oauthProvider === 'string' ? parsed.oauthProvider : null,
    }
  } catch {
    return null
  }
}

export function persistSession(token: string, user: SessionUser): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token)
    window.localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {
    // Storage can be unavailable (private mode / quota). The session then lives in memory only.
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY)
    window.localStorage.removeItem(USER_KEY)
  } catch {
    // Nothing else to clear.
  }
}

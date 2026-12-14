import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { api, ApiError, setUnauthorizedListener } from '../lib/api'
import { clearSession, getSessionUser, getToken, persistSession } from '../lib/session'
import type { Role, SessionUser } from '../types'

type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

interface AuthContextValue {
  user: SessionUser | null
  status: AuthStatus
  login: (email: string, password: string) => Promise<SessionUser>
  googleLogin: (idToken: string) => Promise<SessionUser>
  superAdminLogin: (username: string, password: string) => Promise<SessionUser>
  logout: () => void
  hasRole: (...roles: Role[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => getSessionUser())
  const [status, setStatus] = useState<AuthStatus>(() => {
    return getToken() && getSessionUser() ? 'authenticated' : 'anonymous'
  })

  // The API client calls this after clearing storage on a 401.
  useEffect(() => {
    setUnauthorizedListener(() => {
      setUser(null)
      setStatus('anonymous')
    })

    return () => setUnauthorizedListener(null)
  }, [])

  // Revalidate a restored session so expired or revoked tokens drop straight to /login.
  useEffect(() => {
    const storedToken = getToken()
    const storedUser = getSessionUser()

    if (!storedToken || !storedUser) {
      clearSession()
      setUser(null)
      setStatus('anonymous')
      return
    }

    let active = true

    api.auth
      .me()
      .then((me) => {
        if (!active) return

        const nextUser: SessionUser = {
          ...storedUser,
          userId: me.userId ?? storedUser.userId,
          companyId: me.companyId ?? null,
          email: me.email ?? storedUser.email,
          role: me.role ?? storedUser.role,
        }

        persistSession(storedToken, nextUser)
        setUser(nextUser)
        setStatus('authenticated')
      })
      .catch((error: unknown) => {
        if (!active) return

        if (error instanceof ApiError && error.status === 401) {
          clearSession()
          setUser(null)
          setStatus('anonymous')
          return
        }

        // Backend unreachable: keep the cached session rather than logging the user out.
        setUser(storedUser)
        setStatus('authenticated')
      })

    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const response = await api.auth.login({ email: email.trim().toLowerCase(), password })

    const session: SessionUser = {
      userId: response.user.id,
      companyId: response.user.companyId,
      name: response.user.name,
      email: response.user.email,
      role: response.user.role,
      department: response.user.department ?? null,
      oauthProvider: response.user.oauthProvider ?? null,
    }

    persistSession(response.accessToken, session)
    setUser(session)
    setStatus('authenticated')
    return session
  }, [])

  const googleLogin = useCallback(async (idToken: string) => {
    const response = await api.auth.googleLogin({ idToken })

    const session: SessionUser = {
      userId: response.user.id,
      companyId: response.user.companyId,
      name: response.user.name,
      email: response.user.email,
      role: response.user.role,
      department: response.user.department ?? null,
      oauthProvider: response.user.oauthProvider ?? 'GOOGLE',
    }

    persistSession(response.accessToken, session)
    setUser(session)
    setStatus('authenticated')
    return session
  }, [])

  const superAdminLogin = useCallback(async (username: string, password: string) => {
    const response = await api.superAdmin.login({ username: username.trim(), password })

    const session: SessionUser = {
      userId: null,
      companyId: null,
      name: response.username,
      email: response.username,
      role: response.role ?? 'SUPER_ADMIN',
    }

    persistSession(response.accessToken, session)
    setUser(session)
    setStatus('authenticated')
    return session
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setUser(null)
    setStatus('anonymous')
  }, [])

  const hasRole = useCallback(
    (...roles: Role[]) => (user ? roles.includes(user.role) : false),
    [user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, googleLogin, superAdminLogin, logout, hasRole }),
    [user, status, login, googleLogin, superAdminLogin, logout, hasRole],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.')
  }
  return context
}

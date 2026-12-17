import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Database, ShieldCheck, Sparkles } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ApiError, describeApiError } from '../lib/api'
import { homePathFor } from '../lib/navigation'
import { Button } from '../components/Button'
import { ErrorNotice, FormField, inputClass } from '../components/FormField'
import { FullPageLoader } from '../components/Spinner'

type LoginMode = 'tenant' | 'super'

interface GoogleCredentialResponse {
  credential?: string
}

interface GoogleAccountsIdApi {
  initialize: (options: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
  }) => void
  renderButton: (
    parent: HTMLElement,
    options: { theme?: string; size?: string; width?: string | number; text?: string },
  ) => void
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsIdApi
      }
    }
  }
}

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()

export function LoginPage() {
  const { status, user, login, googleLogin, superAdminLogin } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const prefillEmail = (location.state as { email?: string } | null)?.email ?? ''

  const [mode, setMode] = useState<LoginMode>('tenant')
  const [email, setEmail] = useState(prefillEmail)
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [superPassword, setSuperPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const googleButtonRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || mode !== 'tenant' || status !== 'anonymous') return

    let cancelled = false

    const renderGoogleButton = () => {
      if (cancelled || !googleButtonRef.current) return
      const googleId = window.google?.accounts?.id
      if (!googleId) return

      googleButtonRef.current.innerHTML = ''
      googleId.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (!response.credential || cancelled) return
          setError(null)
          setFieldErrors({})
          setSubmitting(true)
          void googleLogin(response.credential)
            .then((session) => {
              navigate(homePathFor(session.role), { replace: true })
            })
            .catch((oauthError: unknown) => {
              setError(
                describeApiError(
                  oauthError,
                  'Google sign-in failed. Ensure your email is pre-registered in a workspace.',
                ),
              )
            })
            .finally(() => {
              if (!cancelled) setSubmitting(false)
            })
        },
      })

      googleId.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        text: 'signin_with',
      })
    }

    if (window.google?.accounts?.id) {
      renderGoogleButton()
      return () => {
        cancelled = true
      }
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    )

    if (existingScript) {
      existingScript.addEventListener('load', renderGoogleButton)
      return () => {
        cancelled = true
        existingScript.removeEventListener('load', renderGoogleButton)
      }
    }

    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.addEventListener('load', renderGoogleButton)
    document.head.appendChild(script)

    return () => {
      cancelled = true
      script.removeEventListener('load', renderGoogleButton)
    }
  }, [mode, status, googleLogin, navigate])

  if (status === 'loading') {
    return <FullPageLoader label="Checking your session…" />
  }

  if (status === 'authenticated' && user) {
    return <Navigate to={homePathFor(user.role)} replace />
  }

  const switchMode = (nextMode: LoginMode) => {
    if (nextMode === mode) return
    setMode(nextMode)
    setError(null)
    setFieldErrors({})
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    setError(null)
    setFieldErrors({})
    setSubmitting(true)

    try {
      if (mode === 'tenant') {
        const session = await login(email.trim(), password)
        navigate(homePathFor(session.role), { replace: true })
      } else {
        const session = await superAdminLogin(username.trim(), superPassword)
        navigate(homePathFor(session.role), { replace: true })
      }
    } catch (submitError) {
      if (submitError instanceof ApiError) {
        setError(submitError.message)
        setFieldErrors(submitError.validationErrors)
      } else {
        setError(describeApiError(submitError, 'Unable to sign in. Please try again.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-slate-100 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-10 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-violet-500/10 blur-3xl"
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-900/40">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-base font-semibold tracking-tight text-white">Agentra</p>
            <p className="text-[11px] uppercase tracking-[0.16em] text-slate-400">
              Agent-as-a-Service
            </p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white">
            Enterprise answers, grounded in your own documents.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            Agentra turns your company knowledge base into a private AI agent with citations on
            every answer — isolated per tenant, powered by your own Gemini key.
          </p>

          <ul className="mt-8 space-y-4">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-indigo-300 ring-1 ring-white/10">
                <Database className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-white">Tenant-isolated retrieval</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                  Every reply is retrieved from your company's indexed chunks only.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-indigo-300 ring-1 ring-white/10">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-white">Bring your own Gemini key</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                  Keys are encrypted at rest and never returned by the API.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">
          Agentra · Multi-tenant RAG platform for internal teams
        </p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-base font-semibold tracking-tight text-slate-900">Agentra</p>
              <p className="text-xs text-slate-500">AI Agent Platform</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">Welcome back</h2>
            <p className="mt-1 text-sm text-slate-500">
              Sign in to your company workspace or the platform console.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => switchMode('tenant')}
                aria-pressed={mode === 'tenant'}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                  mode === 'tenant'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Company login
              </button>
              <button
                type="button"
                onClick={() => switchMode('super')}
                aria-pressed={mode === 'super'}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                  mode === 'super'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Super admin
              </button>
            </div>

            <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
              {error ? <ErrorNotice message={error} /> : null}

              {mode === 'tenant' ? (
                <>
                  <FormField id="email" label="Work email" error={fieldErrors.email}>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      className={inputClass}
                      placeholder="you@company.com"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </FormField>

                  <FormField id="password" label="Password" error={fieldErrors.password}>
                    <input
                      id="password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      className={inputClass}
                      placeholder="••••••••"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                  </FormField>
                </>
              ) : (
                <>
                  <FormField id="username" label="Admin username" error={fieldErrors.username}>
                    <input
                      id="username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      required
                      className={inputClass}
                      placeholder="Platform operator"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                    />
                  </FormField>

                  <FormField id="super-password" label="Password" error={fieldErrors.password}>
                    <input
                      id="super-password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      className={inputClass}
                      placeholder="••••••••"
                      value={superPassword}
                      onChange={(event) => setSuperPassword(event.target.value)}
                    />
                  </FormField>

                  <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500">
                    Platform access is limited to the configured super administrator account.
                  </p>
                </>
              )}

              <Button
                type="submit"
                className="w-full"
                loading={submitting}
                icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              >
                {mode === 'tenant' ? 'Sign in' : 'Access platform console'}
              </Button>
            </form>

            {mode === 'tenant' && GOOGLE_CLIENT_ID ? (
              <div className="mt-5">
                <div className="relative flex items-center py-2">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="mx-3 shrink text-xs font-medium uppercase tracking-wider text-slate-400">
                    or
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>
                <div ref={googleButtonRef} className="mt-3 flex justify-center" />
              </div>
            ) : null}

            {mode === 'tenant' ? (
              <p className="mt-6 text-center text-sm text-slate-500">
                Need a workspace?{' '}
                <Link
                  to="/register-company"
                  className="font-medium text-indigo-600 transition hover:text-indigo-500"
                >
                  Register your company
                </Link>
              </p>
            ) : null}
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            Accounts are provisioned by your company administrator.
          </p>
        </div>
      </main>
    </div>
  )
}

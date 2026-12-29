import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Database, KeyRound, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ApiError, describeApiError } from '../lib/api'
import { homePathFor } from '../lib/navigation'
import { BrandMark } from '../components/BrandMark'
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
    <div className="grid min-h-dvh bg-canvas lg:h-dvh lg:grid-cols-[1.08fr_1fr] lg:overflow-hidden">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.08] bg-sidebar px-10 py-8 text-white lg:flex xl:px-12 xl:py-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #93C5FD 1px, transparent 1px), linear-gradient(to bottom, #93C5FD 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-[#1D4ED8]/20 to-transparent"
        />

        <div className="relative flex items-center gap-3">
          <BrandMark size="md" />
          <div>
            <p className="text-[16px] font-bold tracking-[-0.025em] text-white">Agentra</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-blue-300/80">
              Enterprise AI Platform
            </p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <span className="auth-stagger-1 inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-blue-500/10 px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-blue-200">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-400" aria-hidden="true" />
            Multi-tenant RAG &amp; MCP
          </span>
          <h1 className="auth-stagger-2 mt-4 text-[2.25rem] font-bold leading-[1.08] tracking-[-0.03em] text-white xl:text-[2.55rem]">
            Enterprise answers, grounded in your own knowledge.
          </h1>
          <p className="auth-stagger-3 mt-3 max-w-md text-[14px] leading-relaxed text-[#94A3B8]">
            Turn internal documents, web sources, and live MCP tools into a secure AI assistant with
            inline citations, real-time streaming, and full RBAC auditability.
          </p>

          <dl className="auth-stagger-3 mt-6 divide-y divide-white/[0.08] border-t border-white/[0.08]">
            <div className="flex items-start gap-3 py-3">
              <span className="mt-0.5 flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-400/25">
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div>
                <dt className="text-[13px] font-semibold text-white">Tenant-isolated hybrid retrieval</dt>
                <dd className="mt-0.5 text-xs leading-snug text-[#94A3B8]">
                  Vector + full-text search pre-filtered by company, clearance tier, and department.
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3 py-3">
              <span className="mt-0.5 flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-300 ring-1 ring-inset ring-teal-400/25">
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div>
                <dt className="text-[13px] font-semibold text-white">Multi-provider BYOK freedom</dt>
                <dd className="mt-0.5 text-xs leading-snug text-[#94A3B8]">
                  Connect Gemini, OpenAI, Claude, Groq, OpenRouter, Ollama, or any custom endpoint.
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3 py-3">
              <span className="mt-0.5 flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300 ring-1 ring-inset ring-violet-400/25">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div>
                <dt className="text-[13px] font-semibold text-white">Security &amp; audit built in</dt>
                <dd className="mt-0.5 text-xs leading-snug text-[#94A3B8]">
                  Encrypted keys at rest, tiered Bucket4j rate limits, and immutable RBAC audit logs.
                </dd>
              </div>
            </div>
          </dl>
        </div>

        <p className="relative font-mono text-[11px] text-[#64748B]">
          Agentra · Built for multi-tenant enterprise teams
        </p>
      </aside>

      <main className="flex items-center justify-center px-4 py-6 sm:px-8 lg:overflow-hidden">
        <div className="w-full max-w-[420px]">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <BrandMark size="md" />
            <div>
              <p className="text-[15px] font-bold tracking-[-0.02em] text-ink">Agentra</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                Enterprise AI Platform
              </p>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-6 sm:p-7">
            <h2 className="text-xl font-bold tracking-[-0.02em] text-ink">Sign in</h2>
            <p className="mt-1 text-[13px] text-ink-secondary">
              Access your company workspace or the platform console.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-surface-muted p-1">
              <button
                type="button"
                onClick={() => switchMode('tenant')}
                aria-pressed={mode === 'tenant'}
                className={`pressable rounded-lg px-3 py-1.5 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  mode === 'tenant'
                    ? 'bg-surface text-ink shadow-xs ring-1 ring-inset ring-line'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Company login
              </button>
              <button
                type="button"
                onClick={() => switchMode('super')}
                aria-pressed={mode === 'super'}
                className={`pressable rounded-lg px-3 py-1.5 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                  mode === 'super'
                    ? 'bg-surface text-ink shadow-xs ring-1 ring-inset ring-line'
                    : 'text-ink-secondary hover:text-ink'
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

                  <p className="rounded-xl border border-line bg-surface-muted/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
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
                  <div className="flex-grow border-t border-line" />
                  <span className="mx-3 shrink font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted">
                    or
                  </span>
                  <div className="flex-grow border-t border-line" />
                </div>
                <div ref={googleButtonRef} className="mt-3 flex justify-center" />
              </div>
            ) : null}

            {mode === 'tenant' ? (
              <p className="mt-6 text-center text-[13px] text-ink-secondary">
                Need a workspace?{' '}
                <Link
                  to="/register-company"
                  className="font-semibold text-accent underline underline-offset-2 decoration-accent-border transition-colors duration-150 hover:text-accent-hover hover:decoration-accent-hover"
                >
                  Register your company
                </Link>
              </p>
            ) : null}
          </div>

          <p className="mt-5 text-center text-xs text-ink-muted">
            Accounts are provisioned by your company administrator.
          </p>
        </div>
      </main>
    </div>
  )
}

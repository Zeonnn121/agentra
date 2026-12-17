import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, ApiError, describeApiError } from '../lib/api'
import { slugify } from '../lib/format'
import { homePathFor } from '../lib/navigation'
import { Button } from '../components/Button'
import { ErrorNotice, FormField, inputClass } from '../components/FormField'
import { FullPageLoader } from '../components/Spinner'
import type { Company } from '../types'

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function RegisterCompanyPage() {
  const { status, user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()

  const [companyName, setCompanyName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [createdCompany, setCreatedCompany] = useState<Company | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  if (status === 'loading') {
    return <FullPageLoader label="Checking your session…" />
  }

  if (status === 'authenticated' && user) {
    return <Navigate to={homePathFor(user.role)} replace />
  }

  const handleCompanyNameChange = (value: string) => {
    setCompanyName(value)
    if (!slugTouched) setSlug(slugify(value))
  }

  const validate = (): string | null => {
    if (!createdCompany) {
      const trimmedName = companyName.trim()
      if (trimmedName.length < 2 || trimmedName.length > 100) {
        return 'Company name must be between 2 and 100 characters.'
      }
      if (!SLUG_PATTERN.test(slug) || slug.length < 2 || slug.length > 60) {
        return 'Workspace slug must be 2–60 characters: lowercase letters, numbers and single hyphens.'
      }
    }

    if (adminName.trim().length < 2 || adminName.trim().length > 100) {
      return 'Administrator name must be between 2 and 100 characters.'
    }
    if (!EMAIL_PATTERN.test(adminEmail.trim())) {
      return 'Enter a valid administrator email address.'
    }
    if (password.length < 8 || password.length > 72) {
      return 'Password must be between 8 and 72 characters.'
    }
    if (password !== confirmPassword) {
      return 'Passwords do not match.'
    }

    return null
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return

    setError(null)
    setFieldErrors({})

    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }

    setSubmitting(true)

    try {
      let company = createdCompany

      if (!company) {
        const registration = await api.companies.create({
          name: companyName.trim(),
          slug,
        })
        company = registration.company
        setCreatedCompany(company)
      }

      await api.auth.register({
        companyId: company.id,
        name: adminName.trim(),
        email: adminEmail.trim().toLowerCase(),
        password,
        role: 'COMPANY_ADMIN',
      })

      toast.success('Workspace created', 'Sign in with your new administrator account.')
      navigate('/login', { replace: true, state: { email: adminEmail.trim().toLowerCase() } })
    } catch (submitError) {
      if (submitError instanceof ApiError) {
        setError(submitError.message)
        setFieldErrors(submitError.validationErrors)
      } else {
        setError(describeApiError(submitError, 'Could not create the workspace. Please try again.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-paper">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-6 sm:px-8 sm:py-8">
        <header className="flex items-center justify-between gap-4 border-b border-hairline pb-5">
          <Link
            to="/login"
            className="flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-md bg-ink font-display text-lg font-semibold leading-none text-paper"
            >
              A
            </span>
            <span>
              <span className="block font-display text-lg font-semibold leading-tight tracking-[-0.02em] text-ink">
                Agentra
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-ink-faint">
                Company onboarding
              </span>
            </span>
          </Link>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-ink-soft transition-colors duration-150 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to sign in
          </Link>
        </header>

        <div className="grid flex-1 gap-10 py-8 lg:grid-cols-[0.8fr_1.4fr] lg:gap-14 lg:py-12">
          <aside className="reveal max-w-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              New workspace
            </p>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-[1.1] tracking-[-0.025em] text-ink sm:text-4xl">
              Set up your company's private agent.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft">
              Register the company, then create its first administrator. A default inactive AI agent
              is created with the workspace.
            </p>

            <ol className="mt-8 border-t border-hairline">
              <li className="flex gap-4 border-b border-hairline py-4">
                <span className="font-mono text-xs text-accent">01</span>
                <div>
                  <p className="text-sm font-medium text-ink">Company details</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                    Name and workspace slug.
                  </p>
                </div>
              </li>
              <li className="flex gap-4 border-b border-hairline py-4">
                <span className="font-mono text-xs text-accent">02</span>
                <div>
                  <p className="text-sm font-medium text-ink">Administrator account</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                    The first Company Admin. You can add employees after signing in.
                  </p>
                </div>
              </li>
            </ol>
          </aside>

          <main className="reveal reveal-1">
            <div className="rounded-xl border border-hairline bg-paper">
              <div className="border-b border-hairline px-6 py-6 sm:px-8">
                <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-ink">
                  Create your Agentra workspace
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                  Two short steps. You will be able to sign in right after.
                </p>
              </div>

              <form className="space-y-7 px-6 py-6 sm:px-8" onSubmit={handleSubmit} noValidate>
                {error ? <ErrorNotice message={error} /> : null}

                {createdCompany ? (
                  <div className="flex items-start gap-3 rounded-lg border border-sage/25 bg-sage-tint px-4 py-3 text-sm text-sage">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p className="leading-relaxed">
                      <span className="font-semibold">{createdCompany.name}</span> is registered
                      (workspace slug{' '}
                      <span className="font-mono text-xs">{createdCompany.slug}</span>). Finish by
                      creating the administrator account.
                    </p>
                  </div>
                ) : null}

                <fieldset className="space-y-4" disabled={submitting || createdCompany !== null}>
                  <legend className="flex items-center gap-2.5 font-display text-lg font-medium tracking-[-0.02em] text-ink">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md border border-accent/25 bg-accent-tint font-mono text-xs font-medium text-accent">
                      1
                    </span>
                    Company details
                  </legend>

                  <FormField
                    id="company-name"
                    label="Company name"
                    error={fieldErrors.name}
                    hint="Shown to everyone in your workspace."
                  >
                    <input
                      id="company-name"
                      name="companyName"
                      type="text"
                      className={inputClass}
                      placeholder="Acme Technologies"
                      autoComplete="organization"
                      value={companyName}
                      onChange={(event) => handleCompanyNameChange(event.target.value)}
                    />
                  </FormField>

                  <FormField
                    id="company-slug"
                    label="Workspace slug"
                    error={fieldErrors.slug}
                    hint="Lowercase letters, numbers and single hyphens."
                  >
                    <div className="flex items-center rounded-lg border border-hairline bg-paper transition-colors duration-150 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
                      <span className="pl-3.5 pr-1 font-mono text-xs text-ink-faint">agentra/</span>
                      <input
                        id="company-slug"
                        name="slug"
                        type="text"
                        className="w-full rounded-r-lg border-0 bg-transparent px-0 py-2.5 pr-3.5 font-mono text-sm text-ink placeholder:text-ink-faint focus:outline-none"
                        placeholder="acme-tech"
                        value={slug}
                        onChange={(event) => {
                          setSlugTouched(true)
                          setSlug(slugify(event.target.value))
                        }}
                      />
                    </div>
                  </FormField>
                </fieldset>

                <div className="border-t border-hairline" />

                <fieldset className="space-y-4" disabled={submitting}>
                  <legend className="flex items-center gap-2.5 font-display text-lg font-medium tracking-[-0.02em] text-ink">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md border border-accent/25 bg-accent-tint font-mono text-xs font-medium text-accent">
                      2
                    </span>
                    Administrator account
                  </legend>

                  <div className="flex items-start gap-3 rounded-lg border border-hairline bg-stone px-4 py-3 text-xs leading-relaxed text-ink-soft">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
                    This account gets full access to documents, agent settings and the Gemini BYOK
                    configuration.
                  </div>

                  <FormField
                    id="admin-name"
                    label="Full name"
                    error={fieldErrors.adminName ?? fieldErrors.name}
                  >
                    <div className="relative">
                      <UserRound
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
                        aria-hidden="true"
                      />
                      <input
                        id="admin-name"
                        name="adminName"
                        type="text"
                        autoComplete="name"
                        className={`${inputClass} pl-10`}
                        placeholder="Admin User"
                        value={adminName}
                        onChange={(event) => setAdminName(event.target.value)}
                      />
                    </div>
                  </FormField>

                  <FormField id="admin-email" label="Work email" error={fieldErrors.email}>
                    <input
                      id="admin-email"
                      name="adminEmail"
                      type="email"
                      autoComplete="email"
                      className={inputClass}
                      placeholder="admin@acmetech.com"
                      value={adminEmail}
                      onChange={(event) => setAdminEmail(event.target.value)}
                    />
                  </FormField>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField
                      id="admin-password"
                      label="Password"
                      error={fieldErrors.password}
                      hint="8–72 characters."
                    >
                      <input
                        id="admin-password"
                        name="password"
                        type="password"
                        autoComplete="new-password"
                        className={inputClass}
                        placeholder="••••••••"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                      />
                    </FormField>

                    <FormField id="admin-confirm" label="Confirm password">
                      <input
                        id="admin-confirm"
                        name="confirmPassword"
                        type="password"
                        autoComplete="new-password"
                        className={inputClass}
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                      />
                    </FormField>
                  </div>
                </fieldset>

                <Button
                  type="submit"
                  className="w-full"
                  loading={submitting}
                  icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                >
                  {createdCompany ? 'Create administrator account' : 'Create workspace'}
                </Button>

                <p className="text-center text-xs leading-relaxed text-ink-faint">
                  By creating a workspace you become its first Company Admin. You can invite
                  employees once signed in.
                </p>
              </form>
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}

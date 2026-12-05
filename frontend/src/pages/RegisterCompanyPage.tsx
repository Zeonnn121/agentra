import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, Sparkles, UserRound } from 'lucide-react'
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
    <div className="min-h-screen bg-slate-100 px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link to="/login" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-base font-semibold tracking-tight text-slate-900">
                Agentra
              </span>
              <span className="block text-xs text-slate-500">Company onboarding</span>
            </span>
          </Link>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-slate-800"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to sign in
          </Link>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-6 py-6 sm:px-8">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Create your Agentra workspace
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Register your company and its first administrator. A default inactive AI agent is
              created with the workspace.
            </p>
          </div>

          <form className="space-y-7 px-6 py-6 sm:px-8" onSubmit={handleSubmit} noValidate>
            {error ? <ErrorNotice message={error} /> : null}

            {createdCompany ? (
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="leading-relaxed">
                  <span className="font-semibold">{createdCompany.name}</span> is registered
                  {''} (workspace slug <span className="font-mono text-xs">{createdCompany.slug}</span>
                  ). Finish by creating the administrator account.
                </p>
              </div>
            ) : null}

            <fieldset className="space-y-4" disabled={submitting || createdCompany !== null}>
              <legend className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600">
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
                <div className="flex items-center rounded-xl border border-slate-200 bg-white shadow-sm focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-500/10">
                  <span className="pl-3.5 pr-1 text-sm text-slate-400">agentra/</span>
                  <input
                    id="company-slug"
                    name="slug"
                    type="text"
                    className="w-full rounded-r-xl border-0 bg-transparent px-0 py-2.5 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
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

            <div className="border-t border-slate-100" />

            <fieldset className="space-y-4" disabled={submitting}>
              <legend className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-600">
                  2
                </span>
                Administrator account
              </legend>

              <div className="flex items-start gap-3 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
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
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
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

            <p className="text-center text-xs leading-relaxed text-slate-400">
              By creating a workspace you become its first Company Admin. You can invite employees
              once signed in.
            </p>
          </form>
        </div>
      </div>
    </div>
  )
}

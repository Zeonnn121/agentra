import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bot, Copy, Info, RotateCcw, Save, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, ApiError, describeApiError } from '../lib/api'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ErrorNotice, FormField, inputClass, textareaClass } from '../components/FormField'
import { InlineLoader } from '../components/Spinner'
import { PageHeader, SectionCard } from '../components/PageHeader'
import type { AgentAuthMode, AgentSummary } from '../types'

function promptCacheKey(companyId: string | null): string {
  return `agentra.agentPrompt.${companyId ?? 'unknown'}`
}

export function AgentSettingsPage() {
  const { user } = useAuth()
  const toast = useToast()

  const [agent, setAgent] = useState<AgentSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [missingAgent, setMissingAgent] = useState(false)

  const [name, setName] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')
  const [initialPrompt, setInitialPrompt] = useState('')
  const [isActive, setIsActive] = useState(false)
  const [authMode, setAuthMode] = useState<AgentAuthMode>('HYBRID')
  const [allowedOrigins, setAllowedOrigins] = useState('')
  const [promptFromServer, setPromptFromServer] = useState(false)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const loadAgent = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    setMissingAgent(false)

    try {
      const summary = await api.agents.me()
      const serverPrompt = typeof summary.systemPrompt === 'string' ? summary.systemPrompt : ''

      let cachedPrompt = ''
      if (!serverPrompt) {
        try {
          cachedPrompt = window.localStorage.getItem(promptCacheKey(user?.companyId ?? null)) ?? ''
        } catch {
          cachedPrompt = ''
        }
      }

      const prompt = serverPrompt || cachedPrompt

      setAgent(summary)
      setName(summary.name)
      setIsActive(summary.isActive)
      setAuthMode(summary.authMode ?? 'HYBRID')
      setAllowedOrigins(summary.allowedOrigins ?? '')
      setSystemPrompt(prompt)
      setInitialPrompt(prompt)
      setPromptFromServer(serverPrompt.length > 0)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setAgent(null)
        setMissingAgent(true)
        setName('')
        setSystemPrompt('')
        setInitialPrompt('')
        setIsActive(false)
        setAuthMode('HYBRID')
        setAllowedOrigins('')
        setPromptFromServer(false)
      } else {
        setLoadError(describeApiError(error, 'Could not load the agent configuration.'))
      }
    } finally {
      setLoading(false)
    }
  }, [user?.companyId])

  useEffect(() => {
    void loadAgent()
  }, [loadAgent])

  const isDirty =
    name !== (agent?.name ?? '') ||
    isActive !== (agent?.isActive ?? false) ||
    authMode !== (agent?.authMode ?? 'HYBRID') ||
    allowedOrigins !== (agent?.allowedOrigins ?? '') ||
    systemPrompt !== initialPrompt

  const handleReset = () => {
    setName(agent?.name ?? '')
    setIsActive(agent?.isActive ?? false)
    setAuthMode(agent?.authMode ?? 'HYBRID')
    setAllowedOrigins(agent?.allowedOrigins ?? '')
    setSystemPrompt(initialPrompt)
    setSaveError(null)
    setFieldErrors({})
  }

  const handleCopyEmbedKey = async () => {
    if (!agent?.embedKey) return

    try {
      await navigator.clipboard.writeText(agent.embedKey)
      toast.success('Embed key copied')
    } catch {
      toast.error('Could not copy embed key', 'Select and copy the key manually.')
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    setSaveError(null)
    setFieldErrors({})

    const trimmedName = name.trim()
    const trimmedPrompt = systemPrompt.trim()
    const trimmedOrigins = allowedOrigins.trim()
    const nextErrors: Record<string, string> = {}

    if (trimmedName.length === 0) nextErrors.name = 'Agent name is required.'
    else if (trimmedName.length > 120) nextErrors.name = 'Agent name must not exceed 120 characters.'

    if (trimmedPrompt.length === 0) nextErrors.systemPrompt = 'System prompt is required.'
    else if (trimmedPrompt.length > 8000)
      nextErrors.systemPrompt = 'System prompt must not exceed 8000 characters.'

    if (trimmedOrigins.length > 2000) {
      nextErrors.allowedOrigins = 'Allowed origins must not exceed 2000 characters.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setSaving(true)

    try {
      const updated = await api.agents.updateMe({
        name: trimmedName,
        systemPrompt: trimmedPrompt,
        isActive,
        authMode,
        allowedOrigins: trimmedOrigins,
      })

      setAgent(updated)
      setName(updated.name)
      setIsActive(updated.isActive)
      setAuthMode(updated.authMode ?? authMode)
      setAllowedOrigins(updated.allowedOrigins ?? '')
      setSystemPrompt(trimmedPrompt)
      setInitialPrompt(trimmedPrompt)
      setPromptFromServer(true)
      setMissingAgent(false)

      try {
        window.localStorage.setItem(promptCacheKey(user?.companyId ?? null), trimmedPrompt)
      } catch {
        // Caching the prompt is a convenience only.
      }

      toast.success('Agent updated', 'Changes apply to the next chat message.')
    } catch (error) {
      if (error instanceof ApiError) {
        setSaveError(error.message)
        setFieldErrors(error.validationErrors)
      } else {
        setSaveError(describeApiError(error, 'Could not save the agent configuration.'))
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <InlineLoader label="Loading agent configuration…" />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agent settings"
        description="Control how your company agent introduces itself and when employees are allowed to use it."
        actions={
          <>
            <Badge tone={isActive ? 'success' : 'neutral'}>{isActive ? 'Active' : 'Inactive'}</Badge>
            <Button
              type="submit"
              form="agent-settings-form"
              loading={saving}
              disabled={!isDirty && !missingAgent}
              icon={<Save className="h-4 w-4" aria-hidden="true" />}
            >
              Save changes
            </Button>
          </>
        }
      />

      {loadError ? <ErrorNotice message={loadError} onRetry={() => void loadAgent()} /> : null}

      {missingAgent ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="leading-relaxed">
            No agent exists for this company yet. Fill in the form and save to create one — the
            new agent starts inactive until you switch it on.
          </p>
        </div>
      ) : null}

      <form id="agent-settings-form" onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <SectionCard title="Identity" description="Shown in the chat header and alongside answers.">
            <div className="space-y-4">
              {saveError ? <ErrorNotice message={saveError} /> : null}

              <FormField
                id="agent-name"
                label="Agent name"
                error={fieldErrors.name}
                hint="Up to 120 characters. Employees see this name in chat."
              >
                <input
                  id="agent-name"
                  name="name"
                  type="text"
                  className={inputClass}
                  placeholder="Acme Support Bot"
                  value={name}
                  maxLength={120}
                  onChange={(event) => setName(event.target.value)}
                />
              </FormField>

              <FormField
                id="agent-auth-mode"
                label="Widget authentication mode"
                error={fieldErrors.authMode}
                hint={
                  authMode === 'PUBLIC'
                    ? 'Anyone can chat via the widget (anonymous visitors see Public documents only).'
                    : authMode === 'EMPLOYEE_ONLY'
                      ? 'Only signed-in company members can chat via the widget.'
                      : 'Anonymous visitors see Public documents; signed-in members get role-based document access.'
                }
              >
                <select
                  id="agent-auth-mode"
                  name="authMode"
                  className={inputClass}
                  value={authMode}
                  onChange={(event) => setAuthMode(event.target.value as AgentAuthMode)}
                >
                  <option value="HYBRID">Hybrid (Anonymous + Authenticated)</option>
                  <option value="PUBLIC">Public (Anonymous allowed)</option>
                  <option value="EMPLOYEE_ONLY">Employee Only (Sign-in required)</option>
                </select>
              </FormField>

              <FormField
                id="agent-allowed-origins"
                label="Allowed widget origins (optional)"
                error={fieldErrors.allowedOrigins}
                hint="Comma-separated origins (e.g. https://acme.example, http://localhost:3000). Leave blank to allow any origin."
              >
                <input
                  id="agent-allowed-origins"
                  name="allowedOrigins"
                  type="text"
                  className={inputClass}
                  placeholder="https://acme.example"
                  value={allowedOrigins}
                  maxLength={2000}
                  onChange={(event) => setAllowedOrigins(event.target.value)}
                />
              </FormField>
            </div>
          </SectionCard>

          <SectionCard
            title="System prompt"
            description="Instructions the model receives with every question."
            actions={
              <span className="text-xs tabular-nums text-ink-muted">{systemPrompt.length} / 8000</span>
            }
          >
            <div className="space-y-4">
              {!promptFromServer ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-muted/50 px-3.5 py-3 text-xs leading-relaxed text-ink-secondary">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <span>
                    For security the agent endpoint returns only the name and active status, so the
                    saved prompt is not loaded from the server. Your last saved prompt is
                    remembered in this browser — enter the prompt here to save any other change.
                  </span>
                </div>
              ) : null}

              <FormField
                id="agent-prompt"
                label="Prompt"
                error={fieldErrors.systemPrompt}
                hint="Be explicit about tone, scope and sign-off. Blank prompts are rejected by the API."
              >
                <textarea
                  id="agent-prompt"
                  name="systemPrompt"
                  className={`${textareaClass} min-h-56 font-mono text-[13px]`}
                  placeholder="You are Acme Technologies' official AI assistant. Be concise and always sign off with — Acme AI."
                  value={systemPrompt}
                  maxLength={8000}
                  onChange={(event) => setSystemPrompt(event.target.value)}
                />
              </FormField>
            </div>
          </SectionCard>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="secondary"
              onClick={handleReset}
              disabled={!isDirty || saving}
              icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
            >
              Reset
            </Button>
            <Button
              type="submit"
              loading={saving}
              disabled={!isDirty && !missingAgent}
              icon={<Save className="h-4 w-4" aria-hidden="true" />}
            >
              Save changes
            </Button>
          </div>
        </div>

        <div className="space-y-6">
          <SectionCard title="Availability" description="Whether employees can talk to the agent.">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  {isActive ? 'Active' : 'Inactive'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {isActive
                    ? 'Chat is enabled for company admins and employees.'
                    : 'Chat is blocked with an "inactive" banner until you enable it.'}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label="Toggle agent availability"
                onClick={() => setIsActive((current) => !current)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 ${
                  isActive ? 'bg-emerald-500' : 'bg-line-strong'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform duration-150 [transition-timing-function:var(--ease-out)] ${
                    isActive ? 'translate-x-[1.375rem]' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          </SectionCard>

          <SectionCard title="Agent record">
            <dl className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink-secondary">Agent ID</dt>
                <dd className="max-w-[12rem] truncate font-mono text-xs text-ink" title={agent?.id}>
                  {agent?.id ?? 'Not created yet'}
                </dd>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-secondary">Embed key</dt>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!agent?.embedKey}
                    onClick={() => void handleCopyEmbedKey()}
                    icon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Copy
                  </Button>
                </div>
                <dd className="break-all rounded-lg bg-surface-muted/50 px-2.5 py-2 font-mono text-xs text-ink">
                  {agent?.embedKey ?? 'Not created yet'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink-secondary">Status</dt>
                <dd>{isActive ? 'Active' : 'Inactive'}</dd>
              </div>
            </dl>
          </SectionCard>

          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface px-4 py-3 text-xs leading-relaxed text-ink-secondary shadow-xs">
            <Bot className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <p>
              Keep the prompt focused on company knowledge. The agent is already instructed to
              answer only from retrieved document chunks.
            </p>
          </div>
        </div>
      </form>
    </div>
  )
}

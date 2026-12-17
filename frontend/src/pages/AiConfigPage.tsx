import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { api, ApiError, describeApiError } from '../lib/api'
import { formatDateTime } from '../lib/format'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ErrorNotice, FormField, inputClass } from '../components/FormField'
import { InlineLoader } from '../components/Spinner'
import { PageHeader, SectionCard } from '../components/PageHeader'
import type { AiConfig } from '../types'

const DEFAULT_MODEL = 'gemini-3.5-flash-lite'

export function AiConfigPage() {
  const toast = useToast()

  const [config, setConfig] = useState<AiConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [apiKey, setApiKey] = useState('')
  const [modelName, setModelName] = useState(DEFAULT_MODEL)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const loadConfig = useCallback(async () => {
    setLoading(true)
    setLoadError(null)

    try {
      const response = await api.aiConfig.getGemini()
      setConfig(response)
      setModelName(response.modelName || DEFAULT_MODEL)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setConfig(null)
        setModelName(DEFAULT_MODEL)
      } else {
        setLoadError(describeApiError(error, 'Could not load the Gemini configuration.'))
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    setSaveError(null)
    setFieldErrors({})

    const trimmedKey = apiKey.trim()
    const trimmedModel = modelName.trim()
    const nextErrors: Record<string, string> = {}

    if (trimmedKey.length === 0) nextErrors.apiKey = 'Enter your Gemini API key.'
    else if (trimmedKey.length < 10) nextErrors.apiKey = 'That API key looks too short.'
    else if (trimmedKey.length > 256) nextErrors.apiKey = 'API keys must be 256 characters or fewer.'

    if (trimmedModel.length === 0) nextErrors.modelName = 'Model name is required.'
    else if (trimmedModel.length > 100) nextErrors.modelName = 'Model names must be 100 characters or fewer.'

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setSaving(true)

    try {
      const response = await api.aiConfig.saveGemini({ apiKey: trimmedKey, modelName: trimmedModel })

      setConfig(response)
      setModelName(response.modelName)
      setApiKey('')
      toast.success(
        'Gemini credentials saved',
        'The key is encrypted at rest and will never be returned by the API.',
      )
    } catch (error) {
      if (error instanceof ApiError) {
        setSaveError(error.message)
        setFieldErrors(error.validationErrors)
      } else {
        setSaveError(describeApiError(error, 'Could not save the Gemini configuration.'))
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <InlineLoader label="Loading Gemini configuration…" />
  }

  const configured = config?.apiKeyConfigured === true

  return (
    <div className="reveal space-y-6">
      <PageHeader
        title="AI configuration (BYOK)"
        description="Agentra uses your company's own Gemini API key for embeddings and grounded generation."
        actions={
          <Badge tone={configured ? 'success' : 'warning'}>
            {configured ? 'Key configured' : 'Key not configured'}
          </Badge>
        }
      />

      {loadError ? <ErrorNotice message={loadError} onRetry={() => void loadConfig()} /> : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-6">
          <SectionCard title="Current configuration">
            <dl className="divide-y divide-hairline text-sm">
              <div className="flex items-center justify-between gap-3 pb-3">
                <dt className="text-ink-soft">Provider</dt>
                <dd className="font-mono text-xs font-medium text-ink">
                  {config?.provider ?? 'GEMINI'}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-ink-soft">Model</dt>
                <dd
                  className="max-w-[13rem] truncate font-mono text-xs text-ink"
                  title={config?.modelName}
                >
                  {config?.modelName ?? DEFAULT_MODEL}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-3 py-3">
                <dt className="text-ink-soft">API key</dt>
                <dd>
                  {configured ? (
                    <span className="inline-flex items-center gap-1.5 text-sage">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span className="text-xs font-medium">Configured</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-ochre">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span className="text-xs font-medium">Not configured</span>
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3">
                <dt className="text-ink-soft">Last updated</dt>
                <dd className="text-right text-xs tabular-nums text-ink">
                  {formatDateTime(config?.updatedAt)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-hairline bg-stone px-3.5 py-3 text-xs leading-relaxed text-ink-soft">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
              <p>
                The API never returns the stored key or any part of it, so no masked preview is
                shown. A configured key means encrypted credentials are on file for this workspace.
              </p>
            </div>
          </SectionCard>

          <div className="flex items-start gap-2.5 rounded-xl border border-hairline bg-stone/60 px-4 py-3 text-xs leading-relaxed text-ink-soft">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
            <p>
              Saving a new key replaces the existing one. Changing the model affects new chat
              messages and future document ingestion.
            </p>
          </div>
        </div>

        <SectionCard
          title={configured ? 'Rotate Gemini credentials' : 'Connect Gemini'}
          description="The key is encrypted with AES-256-GCM before it is stored."
        >
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            {saveError ? <ErrorNotice message={saveError} /> : null}

            <FormField
              id="gemini-api-key"
              label="Gemini API key"
              error={fieldErrors.apiKey}
              hint="Paste the full key. It is sent once and never displayed again."
            >
              <input
                id="gemini-api-key"
                name="apiKey"
                type="password"
                autoComplete="off"
                spellCheck={false}
                className={`${inputClass} font-mono text-[13px]`}
                placeholder={configured ? 'Enter a new key to rotate' : 'AIzaSy…'}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
              />
            </FormField>

            <FormField
              id="gemini-model"
              label="Model name"
              error={fieldErrors.modelName}
              hint={`Default: ${DEFAULT_MODEL}`}
            >
              <input
                id="gemini-model"
                name="modelName"
                type="text"
                autoComplete="off"
                spellCheck={false}
                className={`${inputClass} font-mono text-[13px]`}
                placeholder={DEFAULT_MODEL}
                value={modelName}
                maxLength={100}
                onChange={(event) => setModelName(event.target.value)}
              />
            </FormField>

            <Button
              type="submit"
              className="w-full"
              loading={saving}
              icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
            >
              {configured ? 'Rotate key and save' : 'Save and encrypt key'}
            </Button>

            <p className="text-center text-xs leading-relaxed text-ink-faint">
              Both embeddings and chat generation use this key. Without it, chat returns a
              configuration error.
            </p>
          </form>
        </SectionCard>
      </div>
    </div>
  )
}

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bot, Building2, Database, FileText, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, describeApiError } from '../lib/api'
import { formatDate, roleLabel } from '../lib/format'
import { Badge, RoleBadge } from '../components/Badge'
import { Button } from '../components/Button'
import { ErrorNotice } from '../components/FormField'
import { InlineLoader } from '../components/Spinner'
import { PageHeader, SectionCard } from '../components/PageHeader'
import type { AgentSummary, Company, DocumentRecord } from '../types'

function MetricCell({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint?: string
  tone?: 'neutral' | 'success' | 'warning' | 'danger'
}) {
  const valueTone =
    tone === 'success'
      ? 'text-sage'
      : tone === 'warning'
        ? 'text-ochre'
        : tone === 'danger'
          ? 'text-crimson'
          : 'text-ink'

  return (
    <div className="px-5 py-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">{label}</p>
      <p className={`mt-1.5 font-display text-4xl font-medium leading-none tabular-nums ${valueTone}`}>
        {value}
      </p>
      {hint ? <p className="mt-2 text-xs text-ink-soft">{hint}</p> : null}
    </div>
  )
}

export function CompanyOverviewPage() {
  const { user } = useAuth()

  const [company, setCompany] = useState<Company | null>(null)
  const [agent, setAgent] = useState<AgentSummary | null>(null)
  const [documents, setDocuments] = useState<DocumentRecord[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const companyResponse = await api.companies.me()
      setCompany(companyResponse)

      const [agentResult, documentsResult] = await Promise.allSettled([
        api.agents.me(),
        api.documents.list(),
      ])

      setAgent(agentResult.status === 'fulfilled' ? agentResult.value : null)
      setDocuments(documentsResult.status === 'fulfilled' ? documentsResult.value : null)
    } catch (loadError) {
      setError(describeApiError(loadError, 'Could not load the company overview.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return <InlineLoader label="Loading workspace overview…" />
  }

  const completed = documents?.filter((document) => document.status === 'COMPLETED').length ?? 0
  const pending =
    documents?.filter(
      (document) => document.status === 'UPLOADED' || document.status === 'PROCESSING',
    ).length ?? 0
  const failed = documents?.filter((document) => document.status === 'FAILED').length ?? 0

  return (
    <div className="reveal space-y-6">
      <PageHeader
        title="Company overview"
        description="Workspace identity, agent availability and knowledge base health at a glance."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void load()}
            icon={<ArrowRight className="h-4 w-4 rotate-180" aria-hidden="true" />}
          >
            Refresh
          </Button>
        }
      />

      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

      <section className="overflow-hidden rounded-xl border border-hairline bg-paper">
        <header className="flex flex-col gap-2 border-b border-hairline px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-ink">
              Knowledge base
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft sm:text-sm">
              Indexed documents are retrieved for every grounded answer.
            </p>
          </div>
          <Link
            to="/documents"
            className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Open documents
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </header>

        <div className="grid divide-y divide-hairline sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <MetricCell
            label="Searchable"
            value={String(completed)}
            hint="Completed and embedded"
            tone="success"
          />
          <MetricCell
            label="Ingesting"
            value={String(pending)}
            hint="Queued or processing"
            tone={pending > 0 ? 'warning' : 'neutral'}
          />
          <MetricCell
            label="Failed"
            value={String(failed)}
            hint="Needs reprocessing"
            tone={failed > 0 ? 'danger' : 'neutral'}
          />
        </div>

        <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline bg-stone/50 px-5 py-3 text-xs text-ink-soft">
          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
            <span className="tabular-nums">{documents?.length ?? 0} total documents</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-ink-faint" aria-hidden="true" />
            PDF, TXT and MD up to 10 MB
          </span>
          {documents === null ? (
            <span className="text-crimson">Document counts could not be loaded.</span>
          ) : null}
        </footer>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Workspace"
          actions={<Building2 className="h-4 w-4 text-ink-faint" aria-hidden="true" />}
        >
          {company ? (
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
                  Company name
                </dt>
                <dd className="mt-1 font-display text-xl font-medium tracking-[-0.02em] text-ink">
                  {company.name}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
                  Slug
                </dt>
                <dd className="mt-1 font-mono text-xs text-ink">{company.slug}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
                  Created
                </dt>
                <dd className="mt-1 text-xs tabular-nums text-ink">{formatDate(company.createdAt)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
                  Company ID
                </dt>
                <dd className="mt-1 truncate font-mono text-xs text-ink-soft" title={company.id}>
                  {company.id}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-ink-soft">Workspace details are unavailable right now.</p>
          )}
        </SectionCard>

        <SectionCard
          title="AI agent"
          actions={<Bot className="h-4 w-4 text-ink-faint" aria-hidden="true" />}
        >
          {agent ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-xl font-medium tracking-[-0.02em] text-ink">
                    {agent.name}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-soft">Answers grounded in your documents</p>
                </div>
                <Badge tone={agent.isActive ? 'success' : 'neutral'}>
                  {agent.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>

              <div className="rounded-lg border border-hairline bg-stone px-4 py-3 text-xs leading-relaxed text-ink-soft">
                {agent.isActive
                  ? 'Employees can chat with the agent using the company knowledge base.'
                  : 'Chat is disabled. Enable the agent in Agent Settings to let employees use it.'}
              </div>

              <Link
                to="/agent"
                className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-accent transition-colors duration-150 hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Manage agent
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <p className="text-sm text-ink-soft">
              No agent is configured for this company yet.{' '}
              <Link
                to="/agent"
                className="font-medium text-accent underline-offset-4 hover:text-accent-hover hover:underline"
              >
                Create one
              </Link>
              .
            </p>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="Your access"
        actions={<ShieldCheck className="h-4 w-4 text-ink-faint" aria-hidden="true" />}
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-stone font-display text-base font-medium text-ink">
            {roleLabel(user?.role ?? 'EMPLOYEE').slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink">{user?.name}</p>
            <p className="text-xs text-ink-soft">{user?.email}</p>
          </div>
          {user ? <RoleBadge role={user.role} /> : null}
        </div>

        <p className="mt-4 border-t border-hairline pt-4 text-xs leading-relaxed text-ink-soft">
          Company admins can manage documents, agent behaviour and Gemini credentials. Employees
          can chat and browse the knowledge base with read-only access.
        </p>
      </SectionCard>
    </div>
  )
}

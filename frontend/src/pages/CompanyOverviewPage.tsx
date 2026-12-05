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

function StatTile({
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
      ? 'text-emerald-600'
      : tone === 'warning'
        ? 'text-amber-600'
        : tone === 'danger'
          ? 'text-rose-600'
          : 'text-slate-900'

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${valueTone}`}>{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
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
    <div className="space-y-6">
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

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Workspace"
          actions={<Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />}
        >
          {company ? (
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Company name</dt>
                <dd className="mt-1 text-base font-semibold text-slate-900">{company.name}</dd>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-400">Slug</dt>
                  <dd className="mt-1 font-mono text-xs text-slate-700">{company.slug}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-400">Created</dt>
                  <dd className="mt-1 text-xs text-slate-700">{formatDate(company.createdAt)}</dd>
                </div>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Company ID</dt>
                <dd className="mt-1 truncate font-mono text-xs text-slate-500" title={company.id}>
                  {company.id}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-slate-500">Workspace details are unavailable right now.</p>
          )}
        </SectionCard>

        <SectionCard
          title="AI agent"
          actions={<Bot className="h-4 w-4 text-slate-400" aria-hidden="true" />}
        >
          {agent ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-slate-900">{agent.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">Answers grounded in your documents</p>
                </div>
                <Badge tone={agent.isActive ? 'success' : 'neutral'}>
                  {agent.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>

              <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
                {agent.isActive
                  ? 'Employees can chat with the agent using the company knowledge base.'
                  : 'Chat is disabled. Enable the agent in Agent Settings to let employees use it.'}
              </div>

              <Link
                to="/agent"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 transition hover:text-indigo-500"
              >
                Manage agent
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              No agent is configured for this company yet.{' '}
              <Link to="/agent" className="font-medium text-indigo-600 hover:text-indigo-500">
                Create one
              </Link>
              .
            </p>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="Knowledge base"
        description="Indexed documents are retrieved for every grounded answer."
        actions={
          <Link
            to="/documents"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 transition hover:text-indigo-500"
          >
            Open documents
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile
            label="Searchable"
            value={String(completed)}
            hint="Completed and embedded"
            tone="success"
          />
          <StatTile label="Ingesting" value={String(pending)} hint="Queued or processing" tone={pending > 0 ? 'warning' : 'neutral'} />
          <StatTile label="Failed" value={String(failed)} hint="Needs reprocessing" tone={failed > 0 ? 'danger' : 'neutral'} />
        </div>

        {documents === null ? (
          <p className="mt-4 text-xs text-slate-500">Document counts could not be loaded.</p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {documents?.length ?? 0} total documents
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Database className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            PDF, TXT and MD up to 10 MB
          </span>
        </div>
      </SectionCard>

      <SectionCard
        title="Your access"
        actions={<ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />}
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
            {roleLabel(user?.role ?? 'EMPLOYEE').slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900">{user?.name}</p>
            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>
          {user ? <RoleBadge role={user.role} /> : null}
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Company admins can manage documents, agent behaviour and Gemini credentials. Employees
          can chat and browse the knowledge base with read-only access.
        </p>
      </SectionCard>
    </div>
  )
}

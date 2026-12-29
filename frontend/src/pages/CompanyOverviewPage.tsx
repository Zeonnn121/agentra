import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  Bot,
  Clock,
  Coins,
  FileText,
  KeyRound,
  MessageSquare,
  Plug,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { api, describeApiError } from '../lib/api'
import { formatDate, pluralize, roleLabel } from '../lib/format'
import { Badge, RoleBadge } from '../components/Badge'
import { Button } from '../components/Button'
import { ErrorNotice } from '../components/FormField'
import { PageHeader, SectionCard } from '../components/PageHeader'
import type {
  AdminAnalyticsResponse,
  AgentSummary,
  AuditLogRecord,
  Company,
  DocumentRecord,
  McpServerRecord,
} from '../types'

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value)
}

function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function auditBadgeTone(action: string): 'danger' | 'warning' | 'success' | 'info' {
  if (action === 'LOGIN_FAILED' || action === 'RATE_LIMIT_BLOCKED') return 'danger'
  if (action === 'DOCUMENT_ACCESS_CHANGED' || action === 'USER_ROLE_CHANGED' || action === 'DOCUMENT_DELETED') {
    return 'warning'
  }
  if (action === 'LOGIN_SUCCESS' || action === 'OAUTH_LOGIN_SUCCESS') return 'success'
  return 'info'
}

function KpiSkeleton() {
  return (
    <div className="surface-card h-[126px] rounded-2xl p-5">
      <div className="skeleton h-3 w-24 rounded" />
      <div className="skeleton mt-4 h-7 w-20 rounded" />
      <div className="skeleton mt-3 h-3 w-32 rounded" />
    </div>
  )
}

export function CompanyOverviewPage() {
  const { user } = useAuth()

  const [company, setCompany] = useState<Company | null>(null)
  const [agent, setAgent] = useState<AgentSummary | null>(null)
  const [documents, setDocuments] = useState<DocumentRecord[] | null>(null)
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null)
  const [recentEvents, setRecentEvents] = useState<AuditLogRecord[] | null>(null)
  const [mcpServers, setMcpServers] = useState<McpServerRecord[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const companyResponse = await api.companies.me()
      setCompany(companyResponse)

      const [agentResult, documentsResult, analyticsResult, auditResult, mcpResult] =
        await Promise.allSettled([
          api.agents.me(),
          api.documents.list(),
          api.admin.analytics(7),
          api.admin.auditLogs({ page: 0, size: 6 }),
          api.mcpServers.list(),
        ])

      setAgent(agentResult.status === 'fulfilled' ? agentResult.value : null)
      setDocuments(documentsResult.status === 'fulfilled' ? documentsResult.value : null)
      setAnalytics(analyticsResult.status === 'fulfilled' ? analyticsResult.value : null)
      setRecentEvents(auditResult.status === 'fulfilled' ? auditResult.value.content : null)
      setMcpServers(mcpResult.status === 'fulfilled' ? mcpResult.value : null)
    } catch (loadError) {
      setError(describeApiError(loadError, 'Could not load the dashboard.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const totalDocs = documents?.length ?? 0
  const completed = documents?.filter((d) => d.status === 'COMPLETED').length ?? 0
  const pending =
    documents?.filter((d) => d.status === 'UPLOADED' || d.status === 'PROCESSING').length ?? 0
  const failed = documents?.filter((d) => d.status === 'FAILED').length ?? 0
  const activeMcpCount = mcpServers?.filter((s) => s.isActive).length ?? 0
  const completedPct = totalDocs > 0 ? Math.round((completed / totalDocs) * 100) : 0

  const dailyVolume = analytics?.dailyVolume ?? []
  const maxDaily = Math.max(1, ...dailyVolume.map((d) => d.messageCount))

  return (
    <div className="space-y-6">
      <PageHeader
        title={company ? `Welcome back — ${company.name}` : 'Dashboard'}
        description="Live workspace health, agent activity, token consumption, and knowledge base status."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void load()}
              loading={loading}
              icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Refresh
            </Button>
            <Link
              to="/chat"
              className="pressable btn-cobalt inline-flex h-8.5 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-medium text-white"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Open AI Chat
            </Link>
          </>
        }
      />

      {error ? <ErrorNotice message={error} onRetry={() => void load()} /> : null}

      {/* Top KPI Row (real backend data from /api/admin/analytics?days=7 & /api/documents) */}
      {loading && !company ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiSkeleton />
          <KpiSkeleton />
          <KpiSkeleton />
          <KpiSkeleton />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="surface-card-interactive rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Agent Status
              </p>
              <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE] text-[#2563EB]">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <p className="truncate text-xl font-bold tracking-[-0.02em] text-ink">
                {agent ? agent.name : 'Not configured'}
              </p>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Badge tone={agent?.isActive ? 'success' : 'neutral'}>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    agent?.isActive ? 'bg-emerald-500' : 'bg-[#94A3B8]'
                  }`}
                  aria-hidden="true"
                />
                {agent?.isActive ? 'Active' : 'Inactive'}
              </Badge>
              <span className="truncate text-xs text-ink-muted">{activeMcpCount} MCP active</span>
            </div>
          </div>

          <div className="surface-card-interactive rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Conversations (7d)
              </p>
              <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#EEF2FF] to-[#E0E7FF] text-[#4F46E5]">
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
              {analytics ? formatNumber(analytics.totalMessages) : '—'}
            </p>
            <p className="mt-2 text-xs tabular-nums text-ink-muted">
              {analytics
                ? `Across ${pluralize(analytics.totalSessions, 'session')}`
                : 'Available once chats start'}
            </p>
          </div>

          <div className="surface-card-interactive rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Tokens Used (7d)
              </p>
              <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F0FDFA] to-[#CCFBF1] text-[#0D9488]">
                <Coins className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
              {analytics ? formatNumber(analytics.totalTokens) : '—'}
            </p>
            <p className="mt-2 truncate text-xs tabular-nums text-ink-muted">
              {analytics
                ? `${formatNumber(analytics.totalPromptTokens)} in · ${formatNumber(analytics.totalCompletionTokens)} out`
                : 'No token usage recorded'}
            </p>
          </div>

          <div className="surface-card-interactive rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                Avg Latency (7d)
              </p>
              <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F5F3FF] to-[#EDE9FE] text-[#7C3AED]">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
              {analytics ? formatLatency(analytics.avgLatencyMs) : '—'}
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              {analytics?.thumbsUpRate !== null && analytics?.thumbsUpRate !== undefined
                ? `${analytics.thumbsUpRate.toFixed(0)}% positive feedback`
                : 'End-to-end turn duration'}
            </p>
          </div>
        </div>
      )}

      {/* Charts & Knowledge Base Row */}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <SectionCard
          title="7-Day Conversation Volume"
          description="Real assistant replies recorded per day"
          actions={
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent transition-colors duration-150 hover:text-accent-hover"
            >
              Full analytics
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {dailyVolume.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface-muted/40 text-center">
              <Activity className="h-5 w-5 text-ink-muted" aria-hidden="true" />
              <p className="text-xs font-medium text-ink-secondary">No conversation volume yet</p>
              <Link to="/chat" className="text-xs font-semibold text-accent hover:underline">
                Start a conversation
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex h-44 items-end gap-2 pt-6">
                {dailyVolume.map((point) => {
                  const pct = Math.max(8, Math.round((point.messageCount / maxDaily) * 100))
                  return (
                    <div
                      key={point.date}
                      className="group relative flex flex-1 flex-col items-center justify-end"
                    >
                      <div className="pointer-events-none absolute -top-9 z-10 hidden whitespace-nowrap rounded-lg bg-sidebar px-2.5 py-1 font-mono text-[10px] font-medium text-white shadow-lg group-hover:block">
                        {point.date}: {point.messageCount} msgs · {formatNumber(point.totalTokens)} tok
                      </div>
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-[#2563EB] to-[#0D9488] opacity-90 transition-[opacity,filter] duration-150 group-hover:opacity-100 group-hover:brightness-110"
                        style={{ height: `${pct}%` }}
                        aria-label={`${point.date}: ${point.messageCount} messages`}
                      />
                    </div>
                  )
                })}
              </div>
              <div className="flex items-center justify-between border-t border-line pt-2 font-mono text-[10px] tabular-nums text-ink-muted">
                <span>{dailyVolume[0]?.date}</span>
                <span>{dailyVolume[dailyVolume.length - 1]?.date}</span>
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Knowledge Base Health"
          description="Document indexing status across your workspace"
          actions={
            <Link
              to="/documents"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent transition-colors duration-150 hover:text-accent-hover"
            >
              Manage
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-3xl font-bold tracking-[-0.03em] tabular-nums text-ink">
                  {totalDocs}
                </p>
                <p className="text-xs text-ink-muted">Total ingested items</p>
              </div>
              <Badge tone={failed > 0 ? 'warning' : 'success'}>
                {completedPct}% indexed
              </Badge>
            </div>

            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
              {totalDocs > 0 ? (
                <>
                  <div
                    className="bg-emerald-500 transition-[width] duration-300"
                    style={{ width: `${(completed / totalDocs) * 100}%` }}
                  />
                  <div
                    className="bg-amber-400 transition-[width] duration-300"
                    style={{ width: `${(pending / totalDocs) * 100}%` }}
                  />
                  <div
                    className="bg-rose-500 transition-[width] duration-300"
                    style={{ width: `${(failed / totalDocs) * 100}%` }}
                  />
                </>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl border border-[#A7F3D0]/70 bg-[#ECFDF5]/60 px-3 py-2.5">
                <p className="text-[11px] font-medium text-[#047857]">Indexed</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#065F46]">{completed}</p>
              </div>
              <div className="rounded-xl border border-[#FDE68A]/70 bg-[#FFFBEB]/60 px-3 py-2.5">
                <p className="text-[11px] font-medium text-[#B45309]">Pending</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#92400E]">{pending}</p>
              </div>
              <div className="rounded-xl border border-[#FECDD3]/70 bg-[#FFF1F2]/60 px-3 py-2.5">
                <p className="text-[11px] font-medium text-[#BE123C]">Failed</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#9F1239]">{failed}</p>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Recent Activity & Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <SectionCard
          title="Recent Activity"
          description="Latest security and RBAC audit events"
          actions={
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent transition-colors duration-150 hover:text-accent-hover"
            >
              View audit log
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {!recentEvents || recentEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-surface-muted/40 py-10 text-center">
              <ShieldCheck className="h-5 w-5 text-ink-muted" aria-hidden="true" />
              <p className="text-xs font-medium text-ink-secondary">No recent audit events recorded yet</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {recentEvents.map((event) => (
                <li key={event.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Badge tone={auditBadgeTone(event.action)}>{event.action}</Badge>
                    <span className="truncate text-xs text-ink-secondary" title={event.actorEmail ?? 'System'}>
                      {event.actorEmail ?? 'System'}
                    </span>
                  </div>
                  <span className="shrink-0 whitespace-nowrap font-mono text-[11px] tabular-nums text-ink-muted">
                    {formatTimestamp(event.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Quick Actions" description="Jump straight to core workspace controls">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
            {[
              {
                to: '/documents',
                icon: FileText,
                title: 'Upload documents or URLs',
                sub: 'PDF, DOCX, TXT, MD, CSV',
                tint: 'bg-[#EFF6FF] text-[#2563EB]',
              },
              {
                to: '/ai-config',
                icon: KeyRound,
                title: 'Configure AI Providers',
                sub: 'Gemini, OpenAI, Claude, Ollama',
                tint: 'bg-[#F0FDFA] text-[#0D9488]',
              },
              {
                to: '/mcp-servers',
                icon: Plug,
                title: 'Connect MCP Servers',
                sub: 'Live external tool discovery',
                tint: 'bg-[#F5F3FF] text-[#7C3AED]',
              },
              {
                to: '/team',
                icon: Users,
                title: 'Manage Team & Roles',
                sub: 'RBAC hierarchy & departments',
                tint: 'bg-[#FFFBEB] text-[#B45309]',
              },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="pressable group flex items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 hover:border-accent-border hover:bg-accent-soft/40"
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${item.tint}`}>
                  <item.icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-ink">{item.title}</span>
                  <span className="block truncate text-xs text-ink-muted">{item.sub}</span>
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>

          {company && user ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-ink-muted">
              <span className="truncate font-mono">
                {company.slug} · created {formatDate(company.createdAt)}
              </span>
              <RoleBadge role={user.role} />
            </div>
          ) : (
            <div className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
              Signed in as {roleLabel(user?.role ?? 'EMPLOYEE')}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  )
}

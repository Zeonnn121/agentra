import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  FileText,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react'
import { api, describeApiError } from '../lib/api'
import { pluralize } from '../lib/format'
import { Badge, RoleBadge } from '../components/Badge'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice } from '../components/FormField'
import { PageHeader, SectionCard } from '../components/PageHeader'
import { InlineLoader } from '../components/Spinner'
import type {
  AdminAnalyticsResponse,
  AuditAction,
  AuditLogPageResponse,
  AuditLogRecord,
  Role,
} from '../types'

const DAY_OPTIONS = [
  { value: 7, label: '7d' },
  { value: 30, label: '30d' },
  { value: 90, label: '90d' },
] as const

const AUDIT_ACTIONS: Array<{ value: 'ALL' | AuditAction; label: string }> = [
  { value: 'ALL', label: 'All actions' },
  { value: 'LOGIN_SUCCESS', label: 'LOGIN_SUCCESS' },
  { value: 'LOGIN_FAILED', label: 'LOGIN_FAILED' },
  { value: 'OAUTH_LOGIN_SUCCESS', label: 'OAUTH_LOGIN_SUCCESS' },
  { value: 'DOCUMENT_UPLOADED', label: 'DOCUMENT_UPLOADED' },
  { value: 'DOCUMENT_URL_INGESTED', label: 'DOCUMENT_URL_INGESTED' },
  { value: 'DOCUMENT_ACCESS_CHANGED', label: 'DOCUMENT_ACCESS_CHANGED' },
  { value: 'DOCUMENT_DELETED', label: 'DOCUMENT_DELETED' },
  { value: 'USER_ROLE_CHANGED', label: 'USER_ROLE_CHANGED' },
  { value: 'RATE_LIMIT_BLOCKED', label: 'RATE_LIMIT_BLOCKED' },
]

function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value)
}

function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatLocalTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function actionTone(action: string): 'danger' | 'warning' | 'success' | 'info' {
  if (action === 'LOGIN_FAILED' || action === 'RATE_LIMIT_BLOCKED') return 'danger'
  if (
    action === 'DOCUMENT_ACCESS_CHANGED' ||
    action === 'USER_ROLE_CHANGED' ||
    action === 'DOCUMENT_DELETED'
  ) {
    return 'warning'
  }
  if (action === 'LOGIN_SUCCESS' || action === 'OAUTH_LOGIN_SUCCESS') return 'success'
  return 'info'
}

function summarizeDetails(log: AuditLogRecord): string {
  if (!log.detailsJson) {
    return log.resourceId ?? '—'
  }
  try {
    const parsed = JSON.parse(log.detailsJson) as Record<string, unknown>
    const entries = Object.entries(parsed)
      .filter(([, val]) => val !== null && val !== undefined && val !== '')
      .slice(0, 4)
      .map(([key, val]) => `${key}: ${String(val)}`)
    if (entries.length > 0) return entries.join(' · ')
  } catch {
    return log.detailsJson
  }
  return log.resourceId ?? '—'
}

function isKnownRole(role: string | null): role is Role {
  return (
    role === 'SUPER_ADMIN' ||
    role === 'COMPANY_ADMIN' ||
    role === 'MANAGER' ||
    role === 'EMPLOYEE'
  )
}

function KpiSkeleton() {
  return (
    <div className="surface-card h-[126px] rounded-2xl p-5">
      <div className="skeleton h-3 w-20 rounded" />
      <div className="skeleton mt-3.5 h-7 w-24 rounded" />
      <div className="skeleton mt-2.5 h-3 w-36 rounded" />
    </div>
  )
}

export function AnalyticsAuditPage() {
  const [days, setDays] = useState<number>(30)
  const [analytics, setAnalytics] = useState<AdminAnalyticsResponse | null>(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(true)
  const [analyticsError, setAnalyticsError] = useState<string | null>(null)

  const [actionFilter, setActionFilter] = useState<string>('ALL')
  const [page, setPage] = useState<number>(0)
  const [auditPage, setAuditPage] = useState<AuditLogPageResponse | null>(null)
  const [auditLoading, setAuditLoading] = useState(true)
  const [auditError, setAuditError] = useState<string | null>(null)

  const loadAnalytics = useCallback(async (selectedDays: number) => {
    setAnalyticsLoading(true)
    setAnalyticsError(null)
    try {
      const data = await api.admin.analytics(selectedDays)
      setAnalytics(data)
    } catch (error) {
      setAnalyticsError(describeApiError(error, 'Could not load analytics.'))
    } finally {
      setAnalyticsLoading(false)
    }
  }, [])

  const loadAuditLogs = useCallback(async (selectedAction: string, selectedPage: number) => {
    setAuditLoading(true)
    setAuditError(null)
    try {
      const data = await api.admin.auditLogs({
        action: selectedAction === 'ALL' ? undefined : selectedAction,
        page: selectedPage,
        size: 20,
      })
      setAuditPage(data)
    } catch (error) {
      setAuditError(describeApiError(error, 'Could not load audit logs.'))
    } finally {
      setAuditLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAnalytics(days)
  }, [days, loadAnalytics])

  useEffect(() => {
    void loadAuditLogs(actionFilter, page)
  }, [actionFilter, page, loadAuditLogs])

  const handleActionChange = (nextAction: string) => {
    setActionFilter(nextAction)
    setPage(0)
  }

  const maxDailyMessages = Math.max(
    1,
    ...(analytics?.dailyVolume ?? []).map((point) => point.messageCount),
  )

  const maxCitations = Math.max(
    1,
    ...(analytics?.topCitedDocuments ?? []).map((doc) => doc.citationCount),
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Audit"
        description="Assistant volume, token consumption, satisfaction rate, latency, and security events across your workspace."
        actions={
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Analytics time range"
              className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-xs"
            >
              {DAY_OPTIONS.map((option) => {
                const active = days === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDays(option.value)}
                    className={`pressable rounded-lg px-3 py-1 font-mono text-xs font-semibold tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                      active
                        ? 'bg-accent text-white shadow-xs'
                        : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void loadAnalytics(days)
                void loadAuditLogs(actionFilter, page)
              }}
              loading={analyticsLoading || auditLoading}
              icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {analyticsError ? (
        <ErrorNotice message={analyticsError} onRetry={() => void loadAnalytics(days)} />
      ) : null}

      {analyticsLoading && !analytics ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiSkeleton />
          <KpiSkeleton />
          <KpiSkeleton />
          <KpiSkeleton />
        </div>
      ) : analytics ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="surface-card-interactive rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  Total Chats
                </p>
                <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#EFF6FF] to-[#DBEAFE] text-[#2563EB]">
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-[1.8rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
                {formatNumber(analytics.totalMessages)}
              </p>
              <p className="mt-2 text-xs tabular-nums text-ink-muted">
                {pluralize(analytics.totalSessions, 'session')} · last {days}d
              </p>
            </div>

            <div className="surface-card-interactive rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  Satisfaction
                </p>
                <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#ECFDF5] to-[#D1FAE5] text-[#059669]">
                  <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-[1.8rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
                {analytics.thumbsUpRate !== null ? `${analytics.thumbsUpRate.toFixed(1)}%` : '—'}
              </p>
              {analytics.thumbsUpRate !== null ? (
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-rose-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, analytics.thumbsUpRate))}%` }}
                    />
                  </div>
                  <p className="flex items-center gap-3 text-xs tabular-nums text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <ThumbsUp className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                      {formatNumber(analytics.thumbsUpCount)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ThumbsDown className="h-3 w-3 text-[#E11D48]" aria-hidden="true" />
                      {formatNumber(analytics.thumbsDownCount)}
                    </span>
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-ink-muted">No votes yet</p>
              )}
            </div>

            <div
              className="surface-card-interactive rounded-2xl p-5"
              title={`Prompt: ${formatNumber(analytics.totalPromptTokens)} · Completion: ${formatNumber(analytics.totalCompletionTokens)}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  Tokens Used
                </p>
                <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F0FDFA] to-[#CCFBF1] text-[#0D9488]">
                  <Coins className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-[1.8rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
                {formatNumber(analytics.totalTokens)}
              </p>
              <p className="mt-2 truncate text-xs tabular-nums text-ink-muted">
                {formatNumber(analytics.totalPromptTokens)} in ·{' '}
                {formatNumber(analytics.totalCompletionTokens)} out
              </p>
            </div>

            <div className="surface-card-interactive rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  Avg Latency
                </p>
                <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F5F3FF] to-[#EDE9FE] text-[#7C3AED]">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-[1.8rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">
                {formatLatency(analytics.avgLatencyMs)}
              </p>
              <p className="mt-2 text-xs text-ink-muted">End-to-end turn duration</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            <SectionCard
              title="Daily Chat Volume"
              description={`Assistant replies per day over the last ${days} days`}
            >
              {analytics.dailyVolume.length === 0 ? (
                <EmptyState
                  icon={<Activity className="h-5 w-5" aria-hidden="true" />}
                  title="No chat activity yet"
                  description="Daily volume bars appear once employees or widget visitors start chatting."
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex h-48 items-end gap-1.5 overflow-x-auto pb-1 pt-9">
                    {analytics.dailyVolume.map((point) => {
                      const heightPct = Math.max(
                        8,
                        Math.round((point.messageCount / maxDailyMessages) * 100),
                      )
                      return (
                        <div
                          key={point.date}
                          className="group relative flex min-w-[16px] flex-1 flex-col items-center justify-end"
                        >
                          <div className="pointer-events-none absolute -top-9 z-10 hidden whitespace-nowrap rounded-lg bg-sidebar px-2.5 py-1 font-mono text-[10px] font-medium text-white shadow-lg group-hover:block">
                            {point.date} · {point.messageCount} msgs ·{' '}
                            {formatNumber(point.totalTokens)} tok
                          </div>
                          <div
                            className="w-full rounded-t-md bg-gradient-to-t from-[#2563EB] via-[#3B82F6] to-[#2DD4BF] opacity-85 transition-[opacity,filter] duration-150 group-hover:opacity-100 group-hover:brightness-110"
                            style={{ height: `${heightPct}%` }}
                            aria-label={`${point.date}: ${point.messageCount} messages`}
                          />
                        </div>
                      )
                    })}
                  </div>
                  <div className="flex items-center justify-between border-t border-line pt-2 font-mono text-[10px] tabular-nums text-ink-muted">
                    <span>{analytics.dailyVolume[0]?.date}</span>
                    <span className="inline-flex items-center gap-1.5 font-sans text-[11px]">
                      <span className="h-2 w-2 rounded-sm bg-gradient-to-r from-[#2563EB] to-[#2DD4BF]" />
                      Messages / day
                    </span>
                    <span>{analytics.dailyVolume[analytics.dailyVolume.length - 1]?.date}</span>
                  </div>
                </div>
              )}
            </SectionCard>

            <SectionCard
              title="Top Cited Documents"
              description="Most frequently retrieved knowledge sources"
            >
              {analytics.topCitedDocuments.length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-5 w-5" aria-hidden="true" />}
                  title="No citations yet"
                  description="When the agent answers from uploaded files or URLs, top sources appear here."
                />
              ) : (
                <div className="space-y-3.5">
                  {analytics.topCitedDocuments.map((doc, index) => {
                    const widthPct = Math.max(8, Math.round((doc.citationCount / maxCitations) * 100))
                    return (
                      <div key={`${doc.documentId ?? doc.fileName}-${index}`} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-md bg-accent-soft font-mono text-[10px] font-semibold tabular-nums text-accent">
                              {index + 1}
                            </span>
                            <span className="truncate text-[13px] font-medium text-ink" title={doc.fileName}>
                              {doc.fileName}
                            </span>
                          </div>
                          <span className="shrink-0 whitespace-nowrap font-mono text-xs font-medium tabular-nums text-ink-secondary">
                            {pluralize(doc.citationCount, 'citation')}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#0D9488]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </SectionCard>
          </div>
        </>
      ) : null}

      <SectionCard
        title="Security & RBAC Audit Log"
        description="Immutable log of authentication, document permission changes, role updates, and rate-limit blocks"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="audit-action-filter" className="sr-only">
              Filter audit actions
            </label>
            <select
              id="audit-action-filter"
              value={actionFilter}
              onChange={(event) => handleActionChange(event.target.value)}
              className="h-8.5 rounded-lg border border-line bg-surface px-2.5 font-mono text-[11px] font-medium text-ink shadow-xs transition-[border-color,box-shadow] duration-150 focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15"
            >
              {AUDIT_ACTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadAuditLogs(actionFilter, page)}
              loading={auditLoading}
              icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Refresh
            </Button>
          </div>
        }
      >
        {auditError ? (
          <ErrorNotice
            message={auditError}
            onRetry={() => void loadAuditLogs(actionFilter, page)}
          />
        ) : auditLoading && !auditPage ? (
          <InlineLoader label="Loading audit log…" />
        ) : !auditPage || auditPage.content.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
            title="No audit events match this filter"
            description="Logins, RBAC updates, and rate-limit blocks appear here as they happen."
          />
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line text-left text-xs">
                <thead>
                  <tr className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    <th className="py-2.5 pr-4">Timestamp</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Actor</th>
                    <th className="py-2.5 pr-4">Target / Details</th>
                    <th className="py-2.5">IP Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-ink-secondary">
                  {auditPage.content.map((row) => (
                    <tr key={row.id} className="transition-colors duration-100 hover:bg-surface-muted/50">
                      <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] tabular-nums text-ink-muted">
                        {formatLocalTimestamp(row.createdAt)}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <Badge tone={actionTone(row.action)}>{row.action}</Badge>
                      </td>
                      <td className="min-w-0 py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-ink [overflow-wrap:anywhere]">
                            {row.actorEmail ?? 'Anonymous / System'}
                          </span>
                          {isKnownRole(row.actorRole) ? (
                            <RoleBadge role={row.actorRole} />
                          ) : row.actorRole ? (
                            <Badge tone="neutral">{row.actorRole}</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="max-w-md py-3 pr-4">
                        <div className="flex min-w-0 flex-col gap-0.5">
                          {row.resourceType ? (
                            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                              {row.resourceType}
                            </span>
                          ) : null}
                          <span
                            className="truncate text-ink-secondary"
                            title={summarizeDetails(row)}
                          >
                            {summarizeDetails(row)}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3 font-mono text-[11px] tabular-nums text-ink-muted">
                        {row.ipAddress ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-line pt-3 text-xs text-ink-muted sm:flex-row">
              <span className="tabular-nums">
                Page {auditPage.page + 1} of {Math.max(1, auditPage.totalPages)} ·{' '}
                {pluralize(auditPage.totalElements, 'event')}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={auditPage.page <= 0 || auditLoading}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  icon={<ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={auditPage.page + 1 >= auditPage.totalPages || auditLoading}
                  onClick={() => setPage((p) => p + 1)}
                  icon={<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

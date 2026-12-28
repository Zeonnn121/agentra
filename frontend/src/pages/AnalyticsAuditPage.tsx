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
  ThumbsUp,
} from 'lucide-react'
import { api, describeApiError } from '../lib/api'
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

function formatCompactNumber(value: number): string {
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
  if (action === 'DOCUMENT_ACCESS_CHANGED' || action === 'USER_ROLE_CHANGED') return 'warning'
  if (action === 'DOCUMENT_DELETED') return 'warning'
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Audit"
        description="Monitor assistant usage, token spend, user satisfaction, and enterprise RBAC security events."
        actions={
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Analytics time range"
              className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
            >
              {DAY_OPTIONS.map((option) => {
                const active = days === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDays(option.value)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
        <InlineLoader label="Loading workspace analytics…" />
      ) : analytics ? (
        <>
          {/* Top 4 KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Total Chats
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
                {formatCompactNumber(analytics.totalMessages)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Across {formatCompactNumber(analytics.totalSessions)} sessions ({days}d)
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Satisfaction Rate
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
                {analytics.thumbsUpRate !== null ? `${analytics.thumbsUpRate.toFixed(1)}%` : 'No votes yet'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                👍 {formatCompactNumber(analytics.thumbsUpCount)} &middot; 👎{' '}
                {formatCompactNumber(analytics.thumbsDownCount)}
              </p>
            </div>

            <div
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              title={`Prompt: ${formatCompactNumber(analytics.totalPromptTokens)} · Completion: ${formatCompactNumber(analytics.totalCompletionTokens)}`}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Tokens Used
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Coins className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
                {formatCompactNumber(analytics.totalTokens)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Prompt {formatCompactNumber(analytics.totalPromptTokens)} &middot; Completion{' '}
                {formatCompactNumber(analytics.totalCompletionTokens)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Avg Response Time
                </p>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
                {formatLatency(analytics.avgLatencyMs)}
              </p>
              <p className="mt-1 text-xs text-slate-500">End-to-end assistant turn latency</p>
            </div>
          </div>

          {/* Two-Column Insights Row */}
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard
              title="Daily Chat Volume"
              description={`Assistant replies per day over the last ${days} days`}
            >
              {analytics.dailyVolume.length === 0 ? (
                <EmptyState
                  icon={<Activity className="h-5 w-5" aria-hidden="true" />}
                  title="No chat activity yet"
                  description="Daily volume bars will appear here once employees or widget visitors start chatting."
                />
              ) : (
                <div className="space-y-3">
                  <div className="flex h-44 items-end gap-1.5 overflow-x-auto pb-1 pt-4">
                    {analytics.dailyVolume.map((point) => {
                      const heightPct = Math.max(8, Math.round((point.messageCount / maxDailyMessages) * 100))
                      return (
                        <div
                          key={point.date}
                          className="group relative flex min-w-[14px] flex-1 flex-col items-center justify-end"
                        >
                          <div className="pointer-events-none absolute -top-9 z-10 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-medium text-white shadow-md group-hover:block">
                            {point.date}: {point.messageCount} msgs · {formatCompactNumber(point.totalTokens)} tok
                          </div>
                          <div
                            className="w-full rounded-t-md bg-indigo-500/85 transition-all group-hover:bg-indigo-600"
                            style={{ height: `${heightPct}%` }}
                            aria-label={`${point.date}: ${point.messageCount} messages`}
                          />
                        </div>
                      )
                    })}
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-400">
                    <span>{analytics.dailyVolume[0]?.date}</span>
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
                  description="When the agent answers using uploaded documents or URLs, the top cited sources appear here."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {analytics.topCitedDocuments.map((doc, index) => (
                    <div
                      key={`${doc.documentId ?? doc.fileName}-${index}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600">
                          {index + 1}
                        </span>
                        <span className="truncate text-sm font-medium text-slate-800">
                          {doc.fileName}
                        </span>
                      </div>
                      <Badge tone="info">
                        {doc.citationCount} {doc.citationCount === 1 ? 'citation' : 'citations'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        </>
      ) : null}

      {/* Enterprise Security & RBAC Audit Log Table */}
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
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-xs focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
            icon={<ShieldAlert className="h-6 w-6" aria-hidden="true" />}
            title="No audit events match this filter"
            description="Security events such as logins, RBAC changes, and rate limits will appear here."
          />
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead>
                  <tr className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 pr-4">Timestamp</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Actor</th>
                    <th className="py-2.5 pr-4">Target / Details</th>
                    <th className="py-2.5">IP Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {auditPage.content.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap py-3 pr-4 font-mono text-[11px] text-slate-500">
                        {formatLocalTimestamp(row.createdAt)}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <Badge tone={actionTone(row.action)}>{row.action}</Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-800">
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
                        <div className="flex flex-col gap-0.5">
                          {row.resourceType ? (
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                              {row.resourceType}
                            </span>
                          ) : null}
                          <span className="truncate text-slate-600" title={summarizeDetails(row)}>
                            {summarizeDetails(row)}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3 font-mono text-[11px] text-slate-500">
                        {row.ipAddress ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 sm:flex-row">
              <span>
                Page {auditPage.page + 1} of {Math.max(1, auditPage.totalPages)} &middot;{' '}
                {formatCompactNumber(auditPage.totalElements)} events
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

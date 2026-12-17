import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Info,
  KeyRound,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { api, ApiError, describeApiError } from '../lib/api'
import { formatDateTime } from '../lib/format'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice, FormField, inputClass } from '../components/FormField'
import { PageHeader, SectionCard } from '../components/PageHeader'
import { InlineLoader, Spinner } from '../components/Spinner'
import type { McpServerRecord, McpTestResult } from '../types'

export function McpServersPage() {
  const toast = useToast()

  const [servers, setServers] = useState<McpServerRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [editingServer, setEditingServer] = useState<McpServerRecord | null>(null)
  const [name, setName] = useState('')
  const [serverUrl, setServerUrl] = useState('')
  const [authHeader, setAuthHeader] = useState('')
  const [clearAuthHeader, setClearAuthHeader] = useState(false)
  const [allowInPublicWidget, setAllowInPublicWidget] = useState(false)
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [testingId, setTestingId] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, McpTestResult>>({})
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const [pendingDelete, setPendingDelete] = useState<McpServerRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadServers = useCallback(async () => {
    setLoading(true)
    setLoadError(null)

    try {
      setServers(await api.mcpServers.list())
    } catch (error) {
      setLoadError(describeApiError(error, 'Could not load MCP servers.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadServers()
  }, [loadServers])

  const resetForm = () => {
    setEditingServer(null)
    setName('')
    setServerUrl('')
    setAuthHeader('')
    setClearAuthHeader(false)
    setAllowInPublicWidget(false)
    setIsActive(true)
    setFormError(null)
    setFieldErrors({})
  }

  const openCreateForm = () => {
    resetForm()
    setShowForm(true)
  }

  const openEditForm = (server: McpServerRecord) => {
    setEditingServer(server)
    setName(server.name)
    setServerUrl(server.serverUrl)
    setAuthHeader('')
    setClearAuthHeader(false)
    setAllowInPublicWidget(server.allowInPublicWidget)
    setIsActive(server.isActive)
    setFormError(null)
    setFieldErrors({})
    setShowForm(true)
  }

  const closeForm = () => {
    if (saving) return
    setShowForm(false)
    resetForm()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return

    const trimmedName = name.trim()
    const trimmedUrl = serverUrl.trim()
    const trimmedAuth = authHeader.trim()
    const nextErrors: Record<string, string> = {}

    if (trimmedName.length === 0) nextErrors.name = 'Server name is required.'
    else if (trimmedName.length > 120) nextErrors.name = 'Server name must not exceed 120 characters.'

    if (trimmedUrl.length === 0) nextErrors.serverUrl = 'Server URL is required.'
    else if (trimmedUrl.length > 2000) nextErrors.serverUrl = 'Server URL must not exceed 2000 characters.'

    if (trimmedAuth.length > 2000) nextErrors.authHeader = 'Auth header must not exceed 2000 characters.'

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setSaving(true)
    setFormError(null)
    setFieldErrors({})

    try {
      if (editingServer) {
        const updated = await api.mcpServers.update(editingServer.id, {
          name: trimmedName,
          serverUrl: trimmedUrl,
          ...(trimmedAuth ? { authHeader: trimmedAuth } : {}),
          ...(clearAuthHeader && !trimmedAuth ? { clearAuthHeader: true } : {}),
          allowInPublicWidget,
          isActive,
        })
        setServers((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        )
        toast.success('MCP server updated', `${updated.name} configuration saved.`)
      } else {
        const created = await api.mcpServers.create({
          name: trimmedName,
          serverUrl: trimmedUrl,
          ...(trimmedAuth ? { authHeader: trimmedAuth } : {}),
          allowInPublicWidget,
          isActive,
        })
        setServers((current) => [created, ...current])
        toast.success('MCP server added', `${created.name} is ready to test.`)
      }

      setShowForm(false)
      resetForm()
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message)
        setFieldErrors(error.validationErrors)
      } else {
        setFormError(describeApiError(error, 'Could not save the MCP server.'))
      }
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async (server: McpServerRecord) => {
    if (testingId) return
    setTestingId(server.id)

    try {
      const result = await api.mcpServers.test(server.id)
      setTestResults((current) => ({ ...current, [server.id]: result }))
      if (result.reachable) {
        toast.success(
          'Connection succeeded',
          `Discovered ${result.toolCount} ${result.toolCount === 1 ? 'tool' : 'tools'} on ${server.name}.`,
        )
      } else {
        toast.error('Connection failed', result.error ?? 'Server could not be reached.')
      }
    } catch (error) {
      toast.error('Test failed', describeApiError(error))
    } finally {
      setTestingId(null)
    }
  }

  const handleToggleActive = async (server: McpServerRecord) => {
    if (togglingId) return
    setTogglingId(server.id)

    try {
      const updated = await api.mcpServers.update(server.id, { isActive: !server.isActive })
      setServers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      toast.success(
        updated.isActive ? 'Server enabled' : 'Server disabled',
        `${updated.name} is now ${updated.isActive ? 'active' : 'inactive'}.`,
      )
    } catch (error) {
      toast.error('Update failed', describeApiError(error))
    } finally {
      setTogglingId(null)
    }
  }

  const handleDelete = async () => {
    if (!pendingDelete || deleting) return
    setDeleting(true)

    try {
      await api.mcpServers.remove(pendingDelete.id)
      setServers((current) => current.filter((item) => item.id !== pendingDelete.id))
      setTestResults((current) => {
        const next = { ...current }
        delete next[pendingDelete.id]
        return next
      })
      toast.success('MCP server deleted', `${pendingDelete.name} was removed.`)
      setPendingDelete(null)
    } catch (error) {
      toast.error('Delete failed', describeApiError(error))
    } finally {
      setDeleting(false)
    }
  }

  const activeCount = servers.filter((s) => s.isActive).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="MCP servers"
        description="Connect external Model Context Protocol (MCP) tool servers so your company agent can query live systems."
        actions={
          <>
            <Badge tone="neutral">
              <Plug className="h-3.5 w-3.5" aria-hidden="true" />
              {servers.length} {servers.length === 1 ? 'server' : 'servers'}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadServers()}
              disabled={loading}
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={openCreateForm}
              disabled={showForm || loading}
              icon={<Plus className="h-4 w-4" aria-hidden="true" />}
            >
              Add server
            </Button>
          </>
        }
      />

      {loadError ? <ErrorNotice message={loadError} onRetry={() => void loadServers()} /> : null}

      {showForm ? (
        <SectionCard
          title={editingServer ? `Edit ${editingServer.name}` : 'Add MCP server'}
          description="Provide the HTTP/SSE MCP endpoint URL and optional Authorization header. Headers are encrypted at rest."
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={closeForm}
              disabled={saving}
              aria-label="Close server form"
              icon={<X className="h-4 w-4" aria-hidden="true" />}
            >
              <span className="sr-only">Close</span>
            </Button>
          }
        >
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {formError ? <ErrorNotice message={formError} /> : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="mcp-name"
                label="Server name"
                error={fieldErrors.name}
                hint="A clear label such as Jira, CRM, or Internal HR API."
              >
                <input
                  id="mcp-name"
                  type="text"
                  className={inputClass}
                  placeholder="Acme CRM"
                  value={name}
                  maxLength={120}
                  disabled={saving}
                  onChange={(event) => setName(event.target.value)}
                />
              </FormField>

              <FormField
                id="mcp-url"
                label="Server URL"
                error={fieldErrors.serverUrl}
                hint="Full HTTP(S) URL of the MCP server endpoint."
              >
                <input
                  id="mcp-url"
                  type="url"
                  className={`${inputClass} font-mono text-[13px]`}
                  placeholder="https://mcp.acme.example/mcp"
                  value={serverUrl}
                  maxLength={2000}
                  disabled={saving}
                  onChange={(event) => setServerUrl(event.target.value)}
                />
              </FormField>
            </div>

            <FormField
              id="mcp-auth"
              label={editingServer ? 'Replace auth header (optional)' : 'Authorization header (optional)'}
              error={fieldErrors.authHeader}
              hint={
                editingServer?.hasAuthHeader
                  ? 'An encrypted auth header is already saved. Leave blank to keep it, or enter a new value to replace it.'
                  : 'Sent as the Authorization header (e.g. Bearer sk-...). Never returned by the API.'
              }
            >
              <input
                id="mcp-auth"
                type="password"
                className={`${inputClass} font-mono text-[13px]`}
                placeholder="Bearer ..."
                value={authHeader}
                maxLength={2000}
                autoComplete="off"
                disabled={saving || clearAuthHeader}
                onChange={(event) => setAuthHeader(event.target.value)}
              />
            </FormField>

            {editingServer?.hasAuthHeader ? (
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={clearAuthHeader}
                  disabled={saving}
                  onChange={(event) => {
                    setClearAuthHeader(event.target.checked)
                    if (event.target.checked) setAuthHeader('')
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Remove the saved authorization header
              </label>
            ) : null}

            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={isActive}
                  disabled={saving}
                  onChange={(event) => setIsActive(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  <span className="block font-medium text-slate-900">Active</span>
                  <span className="mt-0.5 block text-slate-500">
                    Allow the company assistant to discover and invoke tools from this server.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={allowInPublicWidget}
                  disabled={saving}
                  onChange={(event) => setAllowInPublicWidget(event.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  <span className="block font-medium text-slate-900">Allow in public widget</span>
                  <span className="mt-0.5 block text-slate-500">
                    Enable anonymous website visitors to invoke these tools (leave off for internal tools).
                  </span>
                </span>
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={closeForm} disabled={saving}>
                Cancel
              </Button>
              <Button
                type="submit"
                loading={saving}
                icon={<Plug className="h-4 w-4" aria-hidden="true" />}
              >
                {editingServer ? 'Save changes' : 'Add server'}
              </Button>
            </div>
          </form>
        </SectionCard>
      ) : null}

      <SectionCard
        title="Configured integrations"
        description={
          loading
            ? 'Loading MCP integrations…'
            : `${activeCount} active · ${servers.length - activeCount} inactive`
        }
      >
        {loading ? (
          <InlineLoader label="Loading MCP servers…" />
        ) : servers.length === 0 ? (
          <EmptyState
            icon={<Plug className="h-6 w-6" aria-hidden="true" />}
            title="No MCP servers connected"
            description="Add an MCP server to give your company agent live external tools alongside your uploaded documents."
            action={
              <Button
                size="sm"
                onClick={openCreateForm}
                icon={<Plus className="h-4 w-4" aria-hidden="true" />}
              >
                Add server
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {servers.map((server) => {
              const isTesting = testingId === server.id
              const isToggling = togglingId === server.id
              const testResult = testResults[server.id]

              return (
                <div key={server.id} className="space-y-3 px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{server.name}</span>
                        <Badge tone={server.isActive ? 'success' : 'neutral'}>
                          {server.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                        {server.hasAuthHeader ? (
                          <Badge tone="sky">
                            <KeyRound className="h-3 w-3" aria-hidden="true" />
                            Auth header
                          </Badge>
                        ) : null}
                        {server.allowInPublicWidget ? (
                          <Badge tone="warning">
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            Public widget
                          </Badge>
                        ) : null}
                      </div>

                      <p
                        className="truncate font-mono text-xs text-slate-500"
                        title={server.serverUrl}
                      >
                        {server.serverUrl}
                      </p>

                      <p className="text-[11px] text-slate-400">
                        Updated {formatDateTime(server.updatedAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={isTesting}
                        disabled={isTesting || isToggling}
                        onClick={() => void handleTest(server)}
                        icon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Test
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isToggling || isTesting}
                        onClick={() => void handleToggleActive(server)}
                      >
                        {isToggling ? (
                          <Spinner className="h-3.5 w-3.5" />
                        ) : server.isActive ? (
                          'Disable'
                        ) : (
                          'Enable'
                        )}
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isToggling || isTesting}
                        onClick={() => openEditForm(server)}
                        aria-label={`Edit ${server.name}`}
                        icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                      >
                        <span className="sr-only">Edit</span>
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isToggling || isTesting}
                        onClick={() => setPendingDelete(server)}
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        aria-label={`Delete ${server.name}`}
                        icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                      >
                        <span className="sr-only">Delete</span>
                      </Button>
                    </div>
                  </div>

                  {testResult ? (
                    <div
                      className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                        testResult.reachable
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                      }`}
                    >
                      {testResult.reachable ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 font-medium">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                            <span>
                              Connected · {testResult.toolCount}{' '}
                              {testResult.toolCount === 1 ? 'tool' : 'tools'} discovered
                            </span>
                          </div>
                          {testResult.discoveredTools.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {testResult.discoveredTools.map((tool) => (
                                <span
                                  key={tool}
                                  className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 font-mono text-[11px] text-emerald-800"
                                >
                                  {tool}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex items-start gap-1.5">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                          <span>{testResult.error || 'Could not connect to MCP server.'}</span>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </SectionCard>

      <div className="flex items-start gap-2 text-xs leading-relaxed text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <p>
          MCP tools are prefixed with <code className="font-mono text-slate-500">mcp_</code> when
          exposed to the agent. Only enable &ldquo;Allow in public widget&rdquo; for tools that are
          safe for unauthenticated visitors.
        </p>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this MCP server?"
        description={
          pendingDelete
            ? `"${pendingDelete.name}" will be permanently removed and its tools will no longer be available to the agent.`
            : ''
        }
        confirmLabel="Delete server"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null)
        }}
      />
    </div>
  )
}

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  ExternalLink,
  FileText,
  Globe,
  Info,
  Lock,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, describeApiError } from '../lib/api'
import { formatBytes, formatDateTime, formatTimeAgo } from '../lib/format'
import { validateUploadFile } from '../lib/files'
import { AccessLevelBadge, Badge, DocumentStatusBadge, FileTypeBadge } from '../components/Badge'
import { Button } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice, FormField, inputClass } from '../components/FormField'
import { FileDropzone } from '../components/FileDropzone'
import { PageHeader, SectionCard } from '../components/PageHeader'
import { InlineLoader, Spinner } from '../components/Spinner'
import type { DocumentAccessLevel, DocumentRecord, TenantUserProfile } from '../types'

const ALL_ACCESS_LEVELS: DocumentAccessLevel[] = ['PUBLIC', 'INTERNAL', 'MANAGER', 'ADMIN_ONLY']
const MANAGER_ACCESS_LEVELS: DocumentAccessLevel[] = ['PUBLIC', 'INTERNAL', 'MANAGER']

export function DocumentsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const isAdmin = user?.role === 'COMPANY_ADMIN'
  const canUpload = user?.role === 'COMPANY_ADMIN' || user?.role === 'MANAGER'

  const [documents, setDocuments] = useState<DocumentRecord[]>([])
  const [members, setMembers] = useState<TenantUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [ingestMode, setIngestMode] = useState<'file' | 'url'>('file')
  const [sourceUrl, setSourceUrl] = useState('')
  const [urlTitle, setUrlTitle] = useState('')
  const [uploadAccessLevel, setUploadAccessLevel] = useState<DocumentAccessLevel>('INTERNAL')
  const [uploadDepartment, setUploadDepartment] = useState(
    user?.role === 'MANAGER' ? (user.department ?? '') : '',
  )
  const [uploadOwnerUserId, setUploadOwnerUserId] = useState('')

  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null)

  const [editingDoc, setEditingDoc] = useState<DocumentRecord | null>(null)
  const [editAccessLevel, setEditAccessLevel] = useState<DocumentAccessLevel>('INTERNAL')
  const [editDepartment, setEditDepartment] = useState('')
  const [editOwnerUserId, setEditOwnerUserId] = useState('')
  const [savingAccess, setSavingAccess] = useState(false)
  const [editAccessError, setEditAccessError] = useState<string | null>(null)

  const [pendingDelete, setPendingDelete] = useState<DocumentRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  const inFlight = useRef(false)

  const loadDocuments = useCallback(async (options?: { silent?: boolean }) => {
    if (inFlight.current) return
    inFlight.current = true

    if (!options?.silent) {
      setLoading(true)
      setLoadError(null)
    }

    try {
      const list = await api.documents.list()
      setDocuments(list)
      setLoadError(null)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setLoadError(describeApiError(error, 'Could not load the document list.'))
    } finally {
      inFlight.current = false
      if (!options?.silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDocuments()
  }, [loadDocuments])

  useEffect(() => {
    if (!isAdmin) return
    void api.users
      .list()
      .then(setMembers)
      .catch(() => {
        // Optional helper list for ownerUserId selection.
      })
  }, [isAdmin])

  const pendingCount = documents.filter(
    (document) => document.status === 'UPLOADED' || document.status === 'PROCESSING',
  ).length

  // Poll every 3 seconds until every document settles on COMPLETED or FAILED.
  useEffect(() => {
    if (pendingCount === 0) return

    const interval = window.setInterval(() => {
      void loadDocuments({ silent: true })
    }, 3000)

    return () => window.clearInterval(interval)
  }, [pendingCount, loadDocuments])

  const handleFile = async (file: File) => {
    if (!canUpload) return

    setUploadError(null)
    const problem = validateUploadFile(file)

    if (problem) {
      setUploadError(problem)
      toast.error('Upload rejected', problem)
      return
    }

    setUploading(true)

    try {
      const created = await api.documents.upload(file, {
        accessLevel: uploadAccessLevel,
        department:
          user?.role === 'MANAGER'
            ? (user.department ?? undefined)
            : uploadDepartment.trim() || undefined,
        ownerUserId: isAdmin && uploadOwnerUserId ? uploadOwnerUserId : undefined,
      })
      setDocuments((current) => [created, ...current.filter((document) => document.id !== created.id)])
      toast.success('Upload queued', `${created.fileName} is queued for indexing.`)
    } catch (error) {
      const message = describeApiError(error, 'The document could not be uploaded.')
      setUploadError(message)
      toast.error('Upload failed', message)
    } finally {
      setUploading(false)
    }
  }

  const handleIngestUrl = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canUpload || uploading) return

    const trimmedUrl = sourceUrl.trim()
    if (!trimmedUrl) {
      setUploadError('Enter a valid https:// URL to ingest.')
      return
    }

    setUploadError(null)
    setUploading(true)

    try {
      const created = await api.documents.ingestUrl({
        url: trimmedUrl,
        ...(urlTitle.trim() ? { title: urlTitle.trim() } : {}),
        accessLevel: uploadAccessLevel,
        department:
          user?.role === 'MANAGER'
            ? (user.department ?? undefined)
            : uploadDepartment.trim() || undefined,
        ownerUserId: isAdmin && uploadOwnerUserId ? uploadOwnerUserId : undefined,
      })
      setDocuments((current) => [created, ...current.filter((document) => document.id !== created.id)])
      setSourceUrl('')
      setUrlTitle('')
      toast.success('Web page queued', `${created.fileName} is queued for scraping and indexing.`)
    } catch (error) {
      const message = describeApiError(error, 'The URL could not be ingested.')
      setUploadError(message)
      toast.error('URL ingestion failed', message)
    } finally {
      setUploading(false)
    }
  }

  const openEditAccess = (document: DocumentRecord) => {
    setEditingDoc(document)
    setEditAccessLevel(document.accessLevel ?? 'INTERNAL')
    setEditDepartment(document.department ?? '')
    setEditOwnerUserId(document.ownerUserId ?? '')
    setEditAccessError(null)
  }

  const handleSaveAccess = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingDoc || savingAccess) return

    setSavingAccess(true)
    setEditAccessError(null)

    try {
      const updated = await api.documents.updateAccess(editingDoc.id, {
        accessLevel: editAccessLevel,
        department: editDepartment.trim() ? editDepartment.trim() : null,
        ownerUserId: editOwnerUserId.trim() ? editOwnerUserId.trim() : null,
      })
      setDocuments((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setEditingDoc(null)
      toast.success('Access updated', `Updated permissions for ${updated.fileName}.`)
    } catch (error) {
      setEditAccessError(describeApiError(error, 'Could not update document access.'))
    } finally {
      setSavingAccess(false)
    }
  }

  const handleReprocess = async (document: DocumentRecord) => {
    setBusyDocumentId(document.id)

    try {
      const updated = await api.documents.reprocess(document.id)
      setDocuments((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      toast.success('Reprocessing started', `${document.fileName} was queued again.`)
    } catch (error) {
      toast.error('Could not reprocess', describeApiError(error))
    } finally {
      setBusyDocumentId(null)
    }
  }

  const handleDelete = async () => {
    if (!pendingDelete) return

    setDeleting(true)

    try {
      await api.documents.remove(pendingDelete.id)
      setDocuments((current) => current.filter((document) => document.id !== pendingDelete.id))
      toast.success('Document deleted', `${pendingDelete.fileName} and its indexed chunks were removed.`)
      setPendingDelete(null)
    } catch (error) {
      toast.error('Delete failed', describeApiError(error))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Knowledge base"
        description="Documents indexed for retrieval-augmented answers. Text is extracted, chunked and embedded, then cited in chat."
        actions={
          <>
            {pendingCount > 0 ? (
              <Badge tone="warning">
                <Spinner className="h-3 w-3" />
                {pendingCount} indexing
              </Badge>
            ) : (
              <Badge tone="neutral">{documents.length} documents</Badge>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadDocuments()}
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {canUpload ? (
        <div className="space-y-4">
          <SectionCard
            title="Ingestion settings"
            description="Configure who can retrieve and view the next uploaded file or web page."
            actions={
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setIngestMode('file')
                    setUploadError(null)
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                    ingestMode === 'file'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Upload file
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIngestMode('url')
                    setUploadError(null)
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                    ingestMode === 'url'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Ingest Web URL
                </button>
              </div>
            }
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="upload-access-level" label="Access level">
                <select
                  id="upload-access-level"
                  className={inputClass}
                  value={uploadAccessLevel}
                  disabled={uploading}
                  onChange={(event) =>
                    setUploadAccessLevel(event.target.value as DocumentAccessLevel)
                  }
                >
                  {(isAdmin ? ALL_ACCESS_LEVELS : MANAGER_ACCESS_LEVELS).map((level) => (
                    <option key={level} value={level}>
                      {level === 'PUBLIC'
                        ? 'Public (0 — Everyone & Widget)'
                        : level === 'INTERNAL'
                          ? 'Internal (1 — Employees+)'
                          : level === 'MANAGER'
                            ? 'Manager (2 — Managers & Admins)'
                            : 'Admin Only (3 — Admins)'}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField
                id="upload-department"
                label="Department (optional)"
                hint={
                  user?.role === 'MANAGER'
                    ? 'Managers can only upload to their own department.'
                    : 'Leave blank for all departments.'
                }
              >
                <input
                  id="upload-department"
                  type="text"
                  className={inputClass}
                  placeholder={user?.role === 'MANAGER' ? 'Your department' : 'e.g. Engineering'}
                  maxLength={100}
                  value={user?.role === 'MANAGER' ? (user.department ?? '') : uploadDepartment}
                  disabled={uploading || user?.role === 'MANAGER'}
                  onChange={(event) => setUploadDepartment(event.target.value)}
                />
              </FormField>

              {isAdmin ? (
                <FormField
                  id="upload-owner"
                  label="Personal owner (optional)"
                  hint="Restrict to a single user (e.g. payslips)."
                >
                  <select
                    id="upload-owner"
                    className={inputClass}
                    value={uploadOwnerUserId}
                    disabled={uploading}
                    onChange={(event) => setUploadOwnerUserId(event.target.value)}
                  >
                    <option value="">Company / Department wide</option>
                    {members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.name} ({member.email})
                      </option>
                    ))}
                  </select>
                </FormField>
              ) : null}
            </div>
          </SectionCard>

          {ingestMode === 'file' ? (
            <FileDropzone disabled={uploading} uploading={uploading} onFile={(file) => void handleFile(file)} />
          ) : (
            <SectionCard
              title="Ingest web page"
              description="Scrape clean text from a public documentation or knowledge base URL."
            >
              <form onSubmit={handleIngestUrl} className="grid gap-4 sm:grid-cols-[1.5fr_1fr_auto] sm:items-end" noValidate>
                <FormField id="ingest-url" label="Web URL">
                  <input
                    id="ingest-url"
                    type="url"
                    className={inputClass}
                    placeholder="https://docs.acme.example/handbook"
                    value={sourceUrl}
                    maxLength={2000}
                    disabled={uploading}
                    onChange={(event) => setSourceUrl(event.target.value)}
                  />
                </FormField>

                <FormField id="ingest-url-title" label="Title (optional)">
                  <input
                    id="ingest-url-title"
                    type="text"
                    className={inputClass}
                    placeholder="Employee Handbook"
                    value={urlTitle}
                    maxLength={200}
                    disabled={uploading}
                    onChange={(event) => setUrlTitle(event.target.value)}
                  />
                </FormField>

                <Button
                  type="submit"
                  loading={uploading}
                  disabled={!sourceUrl.trim()}
                  icon={<Globe className="h-4 w-4" aria-hidden="true" />}
                >
                  Ingest URL
                </Button>
              </form>
            </SectionCard>
          )}
          {uploadError ? <ErrorNotice message={uploadError} /> : null}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <p className="leading-relaxed">
            Read-only access. Only documents matching your clearance level and department are shown.
          </p>
        </div>
      )}

      {editingDoc ? (
        <SectionCard
          title={`Edit access: ${editingDoc.fileName}`}
          description="Changes take effect immediately in retrieval and listing without re-embedding."
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEditingDoc(null)}
              disabled={savingAccess}
              aria-label="Close access editor"
              icon={<X className="h-4 w-4" aria-hidden="true" />}
            >
              <span className="sr-only">Close</span>
            </Button>
          }
        >
          <form onSubmit={handleSaveAccess} className="space-y-4">
            {editAccessError ? <ErrorNotice message={editAccessError} /> : null}
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="edit-access-level" label="Access level">
                <select
                  id="edit-access-level"
                  className={inputClass}
                  value={editAccessLevel}
                  disabled={savingAccess}
                  onChange={(event) =>
                    setEditAccessLevel(event.target.value as DocumentAccessLevel)
                  }
                >
                  {ALL_ACCESS_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField id="edit-department" label="Department (optional)">
                <input
                  id="edit-department"
                  type="text"
                  className={inputClass}
                  placeholder="All departments"
                  maxLength={100}
                  value={editDepartment}
                  disabled={savingAccess}
                  onChange={(event) => setEditDepartment(event.target.value)}
                />
              </FormField>

              <FormField id="edit-owner" label="Personal owner (optional)">
                <select
                  id="edit-owner"
                  className={inputClass}
                  value={editOwnerUserId}
                  disabled={savingAccess}
                  onChange={(event) => setEditOwnerUserId(event.target.value)}
                >
                  <option value="">None (company/department)</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} ({member.email})
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setEditingDoc(null)}
                disabled={savingAccess}
              >
                Cancel
              </Button>
              <Button type="submit" loading={savingAccess}>
                Save access
              </Button>
            </div>
          </form>
        </SectionCard>
      ) : null}

      {pendingCount > 0 ? (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Spinner className="h-3.5 w-3.5 text-indigo-500" />
          <span>Auto-refreshing every 3 seconds while documents are ingesting.</span>
        </div>
      ) : null}

      {loadError ? <ErrorNotice message={loadError} onRetry={() => void loadDocuments()} /> : null}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <InlineLoader label="Loading documents…" />
        ) : documents.length === 0 ? (
          <EmptyState
            icon={<UploadCloud className="h-6 w-6" aria-hidden="true" />}
            title="No documents yet"
            description={
              canUpload
                ? 'Upload a PDF, DOCX, TXT, MD or CSV file (up to 10 MB), or ingest a Web URL.'
                : 'Your company has not uploaded any accessible documents yet.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50/80">
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-5 py-3">
                    Document
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Access
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Added
                  </th>
                  {isAdmin ? (
                    <th scope="col" className="px-5 py-3 text-right">
                      Actions
                    </th>
                  ) : null}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {documents.map((document) => {
                  const busy = busyDocumentId === document.id
                  const canReprocess = document.status !== 'PROCESSING' && !busy

                  return (
                    <tr key={document.id} className="align-top transition hover:bg-slate-50/60">
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                            {document.sourceType === 'URL' ? (
                              <Globe className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <FileText className="h-4 w-4" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="max-w-[22rem] truncate font-medium text-slate-900"
                                title={document.fileName}
                              >
                                {document.fileName}
                              </span>
                              <FileTypeBadge fileType={document.fileType} />
                            </div>
                            {document.sourceType === 'URL' && document.sourceUrl ? (
                              <a
                                href={document.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-0.5 inline-flex max-w-[24rem] items-center gap-1 truncate text-xs text-indigo-600 hover:underline"
                                title={document.sourceUrl}
                              >
                                <span className="truncate">{document.sourceUrl}</span>
                                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                              </a>
                            ) : (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {formatBytes(document.fileSize)} · uploaded {formatTimeAgo(document.createdAt)}
                              </p>
                            )}
                            {document.status === 'FAILED' && document.errorMessage ? (
                              <p className="mt-2 flex max-w-xl items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-2 text-xs leading-relaxed text-rose-700">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>{document.errorMessage}</span>
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-col items-start gap-1">
                          <AccessLevelBadge accessLevel={document.accessLevel ?? 'INTERNAL'} />
                          <span className="text-xs text-slate-500">
                            {document.department ? document.department : 'All departments'}
                          </span>
                          {document.ownerUserId ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              Personal doc
                            </span>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <DocumentStatusBadge status={document.status} />
                          {document.status === 'PROCESSING' ? (
                            <Spinner className="h-3.5 w-3.5 text-amber-500" />
                          ) : null}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                        {formatDateTime(document.createdAt)}
                      </td>

                      {isAdmin ? (
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditAccess(document)}
                              title="Edit document access level and department"
                              aria-label={`Edit access for ${document.fileName}`}
                              icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                            >
                              <span className="sr-only">Edit access</span>
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleReprocess(document)}
                              disabled={!canReprocess}
                              loading={busy}
                              title={
                                document.status === 'PROCESSING'
                                  ? 'Wait for the current ingestion to finish'
                                  : 'Delete old chunks and regenerate embeddings'
                              }
                              aria-label={`Reprocess ${document.fileName}`}
                              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
                            >
                              <span className="sr-only">Reprocess</span>
                            </Button>

                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setPendingDelete(document)}
                              className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                              aria-label={`Delete ${document.fileName}`}
                              icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                            >
                              <span className="sr-only">Delete</span>
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-start gap-2 text-xs leading-relaxed text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <p>
          Deleting a document removes the original file from storage and cascades to its vector
          chunks, so it can no longer be cited in chat.
        </p>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this document?"
        description={
          pendingDelete
            ? `"${pendingDelete.fileName}" will be permanently removed from storage together with all of its indexed chunks. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete document"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!deleting) setPendingDelete(null)
        }}
      />
    </div>
  )
}

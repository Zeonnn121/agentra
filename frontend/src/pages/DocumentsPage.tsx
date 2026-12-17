import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  FileText,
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
import { ErrorNotice, FormField, inputClass, selectClass } from '../components/FormField'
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
    <div className="reveal space-y-6">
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
            title="Upload settings"
            description="Configure who can retrieve and view the next uploaded document."
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="upload-access-level" label="Access level">
                <select
                  id="upload-access-level"
                  className={selectClass}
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
                    className={selectClass}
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

          <FileDropzone
            disabled={uploading}
            uploading={uploading}
            onFile={(file) => void handleFile(file)}
          />
          {uploadError ? <ErrorNotice message={uploadError} /> : null}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-hairline bg-paper px-4 py-3 text-sm text-ink-soft">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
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
                  className={selectClass}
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
                  className={selectClass}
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
            <div className="flex justify-end gap-2 border-t border-hairline pt-4">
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
        <div className="flex items-center gap-2 text-xs text-ink-soft">
          <Spinner className="h-3.5 w-3.5 text-accent" />
          <span>Auto-refreshing every 3 seconds while documents are ingesting.</span>
        </div>
      ) : null}

      {loadError ? <ErrorNotice message={loadError} onRetry={() => void loadDocuments()} /> : null}

      <div className="overflow-hidden rounded-xl border border-hairline bg-paper">
        {loading ? (
          <InlineLoader label="Loading documents…" />
        ) : documents.length === 0 ? (
          <EmptyState
            icon={<UploadCloud className="h-5 w-5" aria-hidden="true" />}
            title="No documents yet"
            description={
              canUpload
                ? 'Upload a PDF, TXT or MD file (up to 10 MB). Ingestion usually finishes within a minute.'
                : 'Your company has not uploaded any accessible documents yet.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b border-hairline bg-stone/60">
                <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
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

              <tbody className="divide-y divide-hairline">
                {documents.map((document) => {
                  const busy = busyDocumentId === document.id
                  const canReprocess = document.status !== 'PROCESSING' && !busy

                  return (
                    <tr key={document.id} className="align-top transition-colors duration-150 hover:bg-stone/40">
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-hairline bg-stone text-ink-soft">
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="max-w-[22rem] truncate font-medium text-ink"
                                title={document.fileName}
                              >
                                {document.fileName}
                              </span>
                              <FileTypeBadge fileType={document.fileType} />
                            </div>
                            <p className="mt-0.5 text-xs tabular-nums text-ink-soft">
                              {formatBytes(document.fileSize)} · uploaded {formatTimeAgo(document.createdAt)}
                            </p>
                            {document.status === 'FAILED' && document.errorMessage ? (
                              <p className="mt-2 flex max-w-xl items-start gap-1.5 rounded-md border border-crimson/20 bg-crimson-tint px-2.5 py-2 text-xs leading-relaxed text-crimson">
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
                          <span className="text-xs text-ink-soft">
                            {document.department ? document.department : 'All departments'}
                          </span>
                          {document.ownerUserId ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent">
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
                            <Spinner className="h-3.5 w-3.5 text-ochre" />
                          ) : null}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs tabular-nums text-ink-soft">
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
                              className="text-crimson hover:bg-crimson-tint hover:text-crimson"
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

      <div className="flex items-start gap-2 text-xs leading-relaxed text-ink-faint">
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

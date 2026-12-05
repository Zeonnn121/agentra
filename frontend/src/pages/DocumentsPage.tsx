import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  FileText,
  Info,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, describeApiError } from '../lib/api'
import { formatBytes, formatDateTime, formatTimeAgo } from '../lib/format'
import { validateUploadFile } from '../lib/files'
import { Badge, DocumentStatusBadge, FileTypeBadge } from '../components/Badge'
import { Button } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice } from '../components/FormField'
import { FileDropzone } from '../components/FileDropzone'
import { PageHeader } from '../components/PageHeader'
import { InlineLoader, Spinner } from '../components/Spinner'
import type { DocumentRecord } from '../types'

export function DocumentsPage() {
  const { user } = useAuth()
  const toast = useToast()
  const canManage = user?.role === 'COMPANY_ADMIN'

  const [documents, setDocuments] = useState<DocumentRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [busyDocumentId, setBusyDocumentId] = useState<string | null>(null)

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
    if (!canManage) return

    setUploadError(null)
    const problem = validateUploadFile(file)

    if (problem) {
      setUploadError(problem)
      toast.error('Upload rejected', problem)
      return
    }

    setUploading(true)

    try {
      const created = await api.documents.upload(file)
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

      {canManage ? (
        <div className="space-y-3">
          <FileDropzone disabled={uploading} uploading={uploading} onFile={(file) => void handleFile(file)} />
          {uploadError ? <ErrorNotice message={uploadError} /> : null}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <p className="leading-relaxed">
            Read-only access. Uploading, reprocessing and deleting documents is restricted to
            company administrators.
          </p>
        </div>
      )}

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
              canManage
                ? 'Upload a PDF, TXT or MD file (up to 10 MB). Ingestion usually finishes within a minute.'
                : 'Your company has not uploaded any documents yet. Ask an administrator to add the knowledge base.'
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
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Added
                  </th>
                  {canManage ? (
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
                            <FileText className="h-4 w-4" aria-hidden="true" />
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
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatBytes(document.fileSize)} · uploaded {formatTimeAgo(document.createdAt)}
                            </p>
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

                      {canManage ? (
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1">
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

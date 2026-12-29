import { useRef, useState } from 'react'
import { UploadCloud } from 'lucide-react'
import { ACCEPTED_FILE_INPUT } from '../lib/files'
import { Button } from './Button'
import { Spinner } from './Spinner'

export function FileDropzone({
  disabled = false,
  uploading = false,
  onFile,
}: {
  disabled?: boolean
  uploading?: boolean
  onFile: (file: File) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragActive, setDragActive] = useState(false)

  const pickFile = (files: FileList | null) => {
    if (!files || files.length === 0) return
    onFile(files[0])
  }

  const openPicker = () => {
    if (disabled || uploading) return
    inputRef.current?.click()
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault()
        if (!disabled && !uploading) setDragActive(true)
      }}
      onDragLeave={(event) => {
        event.preventDefault()
        setDragActive(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDragActive(false)
        if (disabled || uploading) return
        pickFile(event.dataTransfer.files)
      }}
      className={`rounded-xl border-2 border-dashed p-5 transition-[border-color,background-color] duration-150 ${
        dragActive
          ? 'border-accent bg-accent-soft'
          : 'border-line-strong/80 bg-surface-muted/40 hover:border-accent/50 hover:bg-accent-soft/30'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        accept={ACCEPTED_FILE_INPUT}
        disabled={disabled || uploading}
        onChange={(event) => {
          pickFile(event.target.files)
          event.target.value = ''
        }}
      />

      <div className="flex flex-col items-center gap-3.5 text-center sm:flex-row sm:text-left">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#EFF6FF] to-[#F0FDFA] text-accent ring-1 ring-inset ring-accent-border/70">
          {uploading ? <Spinner className="h-5 w-5" /> : <UploadCloud className="h-5 w-5" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">
            {uploading ? 'Uploading and indexing document…' : 'Drop files to add to your knowledge base'}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
            PDF · DOCX · TXT · MD · CSV &nbsp;·&nbsp; up to 10 MB per file
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={openPicker} disabled={disabled || uploading}>
          Browse files
        </Button>
      </div>
    </div>
  )
}

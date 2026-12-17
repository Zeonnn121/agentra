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
      className={`rounded-xl border border-dashed p-5 transition-colors duration-150 ${
        dragActive ? 'border-accent bg-accent-tint' : 'border-hairline bg-stone/60 hover:border-[#cfc8bb]'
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

      <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-hairline bg-paper text-accent">
          {uploading ? <Spinner className="h-5 w-5" /> : <UploadCloud className="h-5 w-5" aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink">
            {uploading ? 'Uploading and indexing…' : 'Drop a document here'}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
            PDF, TXT or MD · up to 10 MB per file
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={openPicker} disabled={disabled || uploading}>
          Browse files
        </Button>
      </div>
    </div>
  )
}

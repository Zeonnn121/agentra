import { useState, type FocusEvent } from 'react'
import { ChevronDown, FileText } from 'lucide-react'
import { formatSimilarity } from '../lib/format'
import type { SourceCitation } from '../types'

function Details({ source }: { source: SourceCitation }) {
  return (
    <>
      <span className="text-hairline" aria-hidden="true">
        /
      </span>
      <span className="whitespace-nowrap tabular-nums">Page {source.pageNumber}</span>
      <span className="text-hairline" aria-hidden="true">
        /
      </span>
      <span className="whitespace-nowrap font-medium tabular-nums text-accent">
        {formatSimilarity(source.similarityScore)} match
      </span>
    </>
  )
}

function SourceChip({ source }: { source: SourceCitation }) {
  return (
    <span
      title={`${source.fileName} · Page ${source.pageNumber} · ${formatSimilarity(source.similarityScore)} match`}
      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-hairline bg-paper px-2.5 py-1 text-xs text-ink-soft"
    >
      <FileText className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
      <span className="max-w-[16rem] truncate font-medium text-ink">{source.fileName}</span>
      <Details source={source} />
    </span>
  )
}

export function SourceCitations({ sources }: { sources: SourceCitation[] }) {
  const [open, setOpen] = useState(false)

  if (sources.length === 0) return null

  const [head, ...rest] = sources

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
  }

  return (
    <div
      className="mt-4"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onBlur={handleBlur}
    >
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
        Sources
      </p>

      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? 'Hide source details' : 'Show source details'}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex max-w-full items-center rounded-md border border-hairline bg-stone px-2.5 py-1 text-left text-xs text-ink-soft transition-colors duration-150 hover:border-accent/40 hover:bg-accent-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <FileText className="mr-1.5 h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
        <span className="max-w-[16rem] truncate font-medium text-ink">{head.fileName}</span>

        <span
          className={`grid transition-[grid-template-columns,opacity] duration-150 ease-out motion-reduce:transition-none ${
            open ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0'
          }`}
          aria-hidden={!open}
        >
          <span className="flex min-w-0 items-center gap-1.5 overflow-hidden pl-1.5">
            <Details source={head} />
          </span>
        </span>

        {rest.length > 0 ? (
          <span
            className={`ml-1.5 rounded border px-1.5 py-px text-[11px] font-semibold tabular-nums transition-colors duration-150 ${
              open
                ? 'border-accent/25 bg-accent-tint text-accent'
                : 'border-hairline bg-paper text-ink-soft'
            }`}
          >
            +{rest.length}
          </span>
        ) : null}

        <ChevronDown
          className={`ml-1 h-3.5 w-3.5 shrink-0 text-ink-faint transition-transform duration-150 motion-reduce:transition-none ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {rest.length > 0 ? (
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-150 ease-out motion-reduce:transition-none ${
            open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
          aria-hidden={!open}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="flex flex-wrap gap-2 pt-2">
              {rest.map((source, index) => (
                <SourceChip key={`${source.documentId}-${source.pageNumber}-${index}`} source={source} />
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

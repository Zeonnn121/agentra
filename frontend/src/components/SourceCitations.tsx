import { useState, type FocusEvent } from 'react'
import { ChevronDown, FileText } from 'lucide-react'
import { formatSimilarity } from '../lib/format'
import type { SourceCitation } from '../types'

function Details({ source }: { source: SourceCitation }) {
  return (
    <>
      <span className="text-slate-300" aria-hidden="true">
        ·
      </span>
      <span className="whitespace-nowrap">Page {source.pageNumber}</span>
      <span className="text-slate-300" aria-hidden="true">
        ·
      </span>
      <span className="whitespace-nowrap font-medium text-indigo-600">
        {formatSimilarity(source.similarityScore)} match
      </span>
    </>
  )
}

function SourceChip({ source }: { source: SourceCitation }) {
  return (
    <span
      title={`${source.fileName} · Page ${source.pageNumber} · ${formatSimilarity(source.similarityScore)} match`}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600"
    >
      <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      <span className="max-w-[16rem] truncate font-medium text-slate-700">{source.fileName}</span>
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
      className="mt-3"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onBlur={handleBlur}
    >
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Sources</p>

      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? 'Hide source details' : 'Show source details'}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen((current) => !current)}
        className="inline-flex max-w-full items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-xs text-slate-600 transition-colors duration-200 hover:border-indigo-200 hover:bg-indigo-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
      >
        <FileText className="mr-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <span className="max-w-[16rem] truncate font-medium text-slate-700">{head.fileName}</span>

        <span
          className={`grid transition-[grid-template-columns,opacity] duration-300 ease-in-out motion-reduce:transition-none ${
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
            className={`ml-1.5 rounded-full px-1.5 py-px text-[11px] font-semibold transition-colors duration-200 ${
              open ? 'bg-indigo-100 text-indigo-700' : 'bg-indigo-50 text-indigo-600'
            }`}
          >
            +{rest.length}
          </span>
        ) : null}

        <ChevronDown
          className={`ml-1 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-300 motion-reduce:transition-none ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {rest.length > 0 ? (
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none ${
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
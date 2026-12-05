import { FileText } from 'lucide-react'
import { formatSimilarity } from '../lib/format'
import type { SourceCitation } from '../types'

export function SourceCitations({ sources }: { sources: SourceCitation[] }) {
  if (sources.length === 0) return null

  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Sources</p>
      <div className="flex flex-wrap gap-2">
        {sources.map((source, index) => (
          <span
            key={`${source.documentId}-${source.pageNumber}-${index}`}
            title={`${source.fileName} · Page ${source.pageNumber} · ${formatSimilarity(source.similarityScore)} match`}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600"
          >
            <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="max-w-[16rem] truncate font-medium text-slate-700">{source.fileName}</span>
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
          </span>
        ))}
      </div>
    </div>
  )
}

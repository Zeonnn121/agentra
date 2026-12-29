import type { ReactNode } from 'react'

export const inputClass =
  'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted'

export const textareaClass = `${inputClass} min-h-32 resize-y leading-relaxed`

export function FormField({
  id,
  label,
  hint,
  error,
  children,
  action,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        {action}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-[#BE123C]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-ink-muted">{hint}</p>
      ) : null}
    </div>
  )
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm text-[#9F1239] sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="min-w-0 leading-relaxed [overflow-wrap:anywhere]">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="pressable shrink-0 self-start rounded-lg border border-[#FDA4AF] bg-surface px-3 py-1.5 text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48]/35 sm:self-auto"
        >
          Try again
        </button>
      ) : null}
    </div>
  )
}

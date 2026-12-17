import type { ReactNode } from 'react'

export const inputClass =
  'w-full rounded-lg border border-hairline bg-paper px-3.5 py-2.5 text-sm text-ink transition-colors duration-150 placeholder:text-ink-faint hover:border-[#cfc8bb] focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:bg-stone disabled:text-ink-faint'

export const textareaClass = `${inputClass} min-h-32 resize-y leading-relaxed`

export const selectClass = `${inputClass} cursor-pointer pr-9`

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
        <p className="text-xs font-medium text-crimson">{error}</p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-ink-soft">{hint}</p>
      ) : null}
    </div>
  )
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-lg border border-crimson/20 bg-crimson-tint px-4 py-3 text-sm text-crimson sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="leading-relaxed">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 self-start rounded-md border border-crimson/25 bg-paper px-3 py-1.5 text-xs font-semibold text-crimson transition-colors duration-150 hover:bg-crimson-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson/40 sm:self-auto"
        >
          Try again
        </button>
      ) : null}
    </div>
  )
}

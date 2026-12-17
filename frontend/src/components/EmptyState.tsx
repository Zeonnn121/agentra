import type { ReactNode } from 'react'

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-hairline bg-stone text-ink-soft">
        {icon}
      </div>
      <div>
        <p className="font-display text-lg font-medium tracking-[-0.02em] text-ink">{title}</p>
        {description ? (
          <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-ink-soft">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  )
}

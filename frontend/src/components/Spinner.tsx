import { Loader2 } from 'lucide-react'

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />
}

export function FullPageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4">
      <div className="flex items-center gap-3 rounded-xl border border-hairline bg-paper px-5 py-4 text-sm text-ink-soft">
        <Spinner className="h-5 w-5 text-accent" />
        <span>{label}</span>
      </div>
    </div>
  )
}

export function InlineLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-ink-soft">
      <Spinner className="h-5 w-5 text-accent" />
      <span>{label}</span>
    </div>
  )
}

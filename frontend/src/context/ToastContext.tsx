import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import type { ToastVariant } from '../types'

interface ToastItem {
  id: number
  variant: ToastVariant
  title: string
  description?: string
}

interface ToastApi {
  success: (title: string, description?: string) => void
  error: (title: string, description?: string) => void
  info: (title: string, description?: string) => void
  dismiss: (id: number) => void
}

const ToastContext = createContext<ToastApi | null>(null)

const TOAST_DURATION_MS = 4500
const MAX_TOASTS = 4

const styles: Record<ToastVariant, { container: string; icon: string }> = {
  success: { container: 'border-[#A7F3D0] bg-surface', icon: 'text-[#059669]' },
  error: { container: 'border-[#FECDD3] bg-surface', icon: 'text-[#E11D48]' },
  info: { container: 'border-[#BFDBFE] bg-surface', icon: 'text-[#2563EB]' },
}

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'success') return <CheckCircle2 className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${styles.success.icon}`} aria-hidden="true" />
  if (variant === 'error') return <AlertCircle className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${styles.error.icon}`} aria-hidden="true" />
  return <Info className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${styles.info.icon}`} aria-hidden="true" />
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const counter = useRef(0)
  const timers = useRef(new Map<number, number>())

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
    const timer = timers.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const push = useCallback((variant: ToastVariant, title: string, description?: string) => {
    counter.current += 1
    const id = counter.current

    setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), { id, variant, title, description }])

    const timer = window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id))
      timers.current.delete(id)
    }, TOAST_DURATION_MS)

    timers.current.set(id, timer)
  }, [])

  useEffect(() => {
    const pending = timers.current
    return () => {
      pending.forEach((timer) => window.clearTimeout(timer))
      pending.clear()
    }
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      success: (title, description) => push('success', title, description),
      error: (title, description) => push('error', title, description),
      info: (title, description) => push('info', title, description),
      dismiss,
    }),
    [push, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2 px-4 sm:left-auto sm:right-4 sm:items-end sm:px-0"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`toast-item pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-3 ${styles[toast.variant].container}`}
            role={toast.variant === 'error' ? 'alert' : 'status'}
          >
            <ToastIcon variant={toast.variant} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-ink">{toast.title}</p>
              {toast.description ? (
                <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary [overflow-wrap:anywhere]">
                  {toast.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="pressable -mr-1 -mt-0.5 shrink-0 rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used inside a ToastProvider.')
  }
  return context
}

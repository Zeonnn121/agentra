import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { Loader2 } from 'lucide-react'

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
type ButtonSize = 'sm' | 'md'

const base =
  'pressable inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-55'

const variants: Record<ButtonVariant, string> = {
  primary: 'btn-cobalt text-white',
  secondary:
    'border border-line bg-surface text-ink shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-line-strong hover:bg-surface-muted/60 active:bg-surface-muted',
  danger:
    'bg-[#E11D48] text-white shadow-[0_1px_2px_rgba(225,29,72,0.28)] hover:bg-[#BE123C] active:bg-[#9F1239]',
  ghost: 'text-ink-secondary hover:bg-surface-muted hover:text-ink',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8.5 px-3 text-[13px]',
  md: 'h-10 px-4 text-sm',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  icon?: ReactNode
  ref?: Ref<HTMLButtonElement>
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  )
}

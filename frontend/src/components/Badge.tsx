import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import type { DocumentAccessLevel, DocumentStatus, Role } from '../types'
import { accessLevelLabel, roleLabel } from '../lib/format'

const tones = {
  neutral: 'bg-surface-muted text-ink-secondary ring-line',
  success: 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]',
  warning: 'bg-[#FFFBEB] text-[#B45309] ring-[#FDE68A]',
  danger: 'bg-[#FFF1F2] text-[#BE123C] ring-[#FECDD3]',
  info: 'bg-[#EFF6FF] text-[#1D4ED8] ring-[#BFDBFE]',
  sky: 'bg-[#F0FDFA] text-[#0F766E] ring-[#99F6E4]',
  violet: 'bg-[#F5F3FF] text-[#6D28D9] ring-[#DDD6FE]',
} as const

type Tone = keyof typeof tones

export function Badge({
  tone = 'neutral',
  children,
  title,
}: {
  tone?: Tone
  children: ReactNode
  title?: string
}) {
  return (
    <span
      title={title}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

const roleTones: Record<Role, Tone> = {
  SUPER_ADMIN: 'violet',
  COMPANY_ADMIN: 'info',
  MANAGER: 'warning',
  EMPLOYEE: 'sky',
}

export function RoleBadge({ role }: { role: Role }) {
  return <Badge tone={roleTones[role]}>{roleLabel(role)}</Badge>
}

const statusTones: Record<DocumentStatus, Tone> = {
  UPLOADED: 'neutral',
  PROCESSING: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
}

const statusLabels: Record<DocumentStatus, string> = {
  UPLOADED: 'Queued',
  PROCESSING: 'Processing',
  COMPLETED: 'Indexed',
  FAILED: 'Failed',
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <Badge tone={statusTones[status]}>
      {status === 'PROCESSING' ? (
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
      ) : status === 'COMPLETED' ? (
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
      ) : status === 'FAILED' ? (
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden="true" />
      ) : null}
      {statusLabels[status]}
    </Badge>
  )
}

const accessLevelTones: Record<DocumentAccessLevel, Tone> = {
  PUBLIC: 'success',
  INTERNAL: 'info',
  MANAGER: 'warning',
  ADMIN_ONLY: 'danger',
}

export function AccessLevelBadge({ accessLevel }: { accessLevel: DocumentAccessLevel }) {
  return <Badge tone={accessLevelTones[accessLevel] ?? 'neutral'}>{accessLevelLabel(accessLevel)}</Badge>
}

const fileTypeTones: Record<string, Tone> = {
  PDF: 'danger',
  DOCX: 'info',
  TXT: 'neutral',
  MD: 'violet',
  CSV: 'success',
  URL: 'sky',
}

export function FileTypeBadge({ fileType }: { fileType: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.04em] ring-1 ring-inset ${
        fileTypeTones[fileType] ?? tones.neutral
      }`}
    >
      {fileType}
    </span>
  )
}

export function GroundedBadge({ grounded }: { grounded: boolean }) {
  if (grounded) {
    return (
      <Badge tone="success">
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        Grounded
      </Badge>
    )
  }

  return (
    <Badge tone="warning">
      <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
      No doc match
    </Badge>
  )
}

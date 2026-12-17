import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import type { DocumentAccessLevel, DocumentStatus, Role } from '../types'
import { accessLevelLabel, roleLabel } from '../lib/format'

const tones = {
  neutral: 'border-hairline bg-stone text-ink-soft',
  success: 'border-sage/25 bg-sage-tint text-sage',
  warning: 'border-ochre/25 bg-ochre-tint text-ochre',
  danger: 'border-crimson/25 bg-crimson-tint text-crimson',
  info: 'border-accent/25 bg-accent-tint text-accent',
  sky: 'border-hairline bg-paper text-ink',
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
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-5 ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

const roleTones: Record<Role, Tone> = {
  SUPER_ADMIN: 'danger',
  COMPANY_ADMIN: 'info',
  MANAGER: 'warning',
  EMPLOYEE: 'neutral',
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
  COMPLETED: 'Completed',
  FAILED: 'Failed',
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return <Badge tone={statusTones[status]}>{statusLabels[status]}</Badge>
}

const accessLevelTones: Record<DocumentAccessLevel, Tone> = {
  PUBLIC: 'success',
  INTERNAL: 'sky',
  MANAGER: 'warning',
  ADMIN_ONLY: 'danger',
}

export function AccessLevelBadge({ accessLevel }: { accessLevel: DocumentAccessLevel }) {
  return <Badge tone={accessLevelTones[accessLevel] ?? 'neutral'}>{accessLevelLabel(accessLevel)}</Badge>
}

const fileTypeTones: Record<string, Tone> = {
  PDF: 'danger',
  TXT: 'neutral',
  MD: 'info',
}

export function FileTypeBadge({ fileType }: { fileType: string }) {
  return <Badge tone={fileTypeTones[fileType] ?? 'neutral'}>{fileType}</Badge>
}

export function GroundedBadge({ grounded }: { grounded: boolean }) {
  if (grounded) {
    return (
      <Badge tone="success">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Grounded
      </Badge>
    )
  }

  return (
    <Badge tone="warning">
      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
      No document match
    </Badge>
  )
}

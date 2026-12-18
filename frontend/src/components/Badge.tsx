import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import type { DocumentAccessLevel, DocumentStatus, Role } from '../types'
import { accessLevelLabel, roleLabel } from '../lib/format'

const tones = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200',
  info: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200',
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
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

const roleTones: Record<Role, Tone> = {
  SUPER_ADMIN: 'info',
  COMPANY_ADMIN: 'neutral',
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
  DOCX: 'info',
  TXT: 'neutral',
  MD: 'sky',
  CSV: 'success',
  URL: 'warning',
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

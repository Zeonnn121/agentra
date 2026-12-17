import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  Info,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, ApiError, describeApiError } from '../lib/api'
import { formatDate, initials, roleLabel } from '../lib/format'
import { Badge, RoleBadge } from '../components/Badge'
import { Button } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice, FormField, inputClass, selectClass } from '../components/FormField'
import { InlineLoader, Spinner } from '../components/Spinner'
import { PageHeader, SectionCard } from '../components/PageHeader'
import type { ManageableRole, TenantUserProfile } from '../types'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const inlineSelectClass =
  'h-8 rounded-md border border-hairline bg-paper px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-[#cfc8bb] focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:bg-stone disabled:text-ink-faint'

const inlineInputClass =
  'h-8 w-32 rounded-md border border-hairline bg-paper px-2.5 text-xs text-ink transition-colors duration-150 placeholder:text-ink-faint hover:border-[#cfc8bb] focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:bg-stone disabled:text-ink-faint'

function roleHint(role: ManageableRole): string {
  if (role === 'COMPANY_ADMIN') return 'Full workspace control: documents, agent, AI config and team.'
  if (role === 'MANAGER') return 'Can chat, read eligible documents, and upload documents for their department.'
  return 'Chat and read-only access to Public and Internal documents.'
}

export function TeamPage() {
  const { user } = useAuth()
  const toast = useToast()

  const [members, setMembers] = useState<TenantUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<ManageableRole>('EMPLOYEE')
  const [department, setDepartment] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [departmentDrafts, setDepartmentDrafts] = useState<Record<string, string>>({})
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null)
  const [pendingDeactivate, setPendingDeactivate] = useState<TenantUserProfile | null>(null)
  const [deactivating, setDeactivating] = useState(false)

  const loadMembers = useCallback(async () => {
    setLoading(true)
    setLoadError(null)

    try {
      setMembers(await api.users.list())
    } catch (error) {
      setLoadError(describeApiError(error, 'Could not load the team.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadMembers()
  }, [loadMembers])

  const resetForm = () => {
    setName('')
    setEmail('')
    setPassword('')
    setRole('EMPLOYEE')
    setDepartment('')
    setCreateError(null)
    setFieldErrors({})
  }

  const closeForm = () => {
    if (creating) return
    setShowForm(false)
    resetForm()
  }

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (creating) return

    const trimmedName = name.trim()
    const trimmedEmail = email.trim().toLowerCase()
    const trimmedDepartment = department.trim()
    const nextErrors: Record<string, string> = {}

    if (trimmedName.length < 2) nextErrors.name = 'Enter a name of at least 2 characters.'
    else if (trimmedName.length > 100) nextErrors.name = 'Name must not exceed 100 characters.'

    if (!EMAIL_PATTERN.test(trimmedEmail)) nextErrors.email = 'Enter a valid email address.'
    else if (members.some((member) => member.email === trimmedEmail))
      nextErrors.email = 'A member with this email already exists.'

    if (password.length < 8) nextErrors.password = 'Use at least 8 characters.'
    else if (password.length > 72) nextErrors.password = 'Password must not exceed 72 characters.'

    if (trimmedDepartment.length > 100) {
      nextErrors.department = 'Department must not exceed 100 characters.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setCreating(true)
    setCreateError(null)
    setFieldErrors({})

    try {
      const created = await api.users.create({
        name: trimmedName,
        email: trimmedEmail,
        password,
        role,
        ...(trimmedDepartment ? { department: trimmedDepartment } : {}),
      })

      setMembers((current) => [...current, created])
      resetForm()
      setShowForm(false)
      toast.success(
        'Team member added',
        `${created.name} can sign in now as ${roleLabel(created.role)}.`,
      )
    } catch (error) {
      if (error instanceof ApiError) {
        setCreateError(error.message)
        setFieldErrors(error.validationErrors)
      } else {
        setCreateError(describeApiError(error, 'The team member could not be created.'))
      }
    } finally {
      setCreating(false)
    }
  }

  const updateMember = async (
    member: TenantUserProfile,
    payload: { name?: string; role?: ManageableRole; department?: string | null; isActive?: boolean },
  ) => {
    setBusyMemberId(member.id)

    try {
      const updated = await api.users.update(member.id, payload)
      setMembers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setDepartmentDrafts((current) => {
        const next = { ...current }
        delete next[updated.id]
        return next
      })
      toast.success(
        'Team updated',
        `${updated.name} is ${updated.isActive ? 'active' : 'inactive'} as ${roleLabel(updated.role)}.`,
      )
      return true
    } catch (error) {
      toast.error('Update failed', describeApiError(error))
      return false
    } finally {
      setBusyMemberId(null)
    }
  }

  const updateMemberAccess = async (
    member: TenantUserProfile,
    nextRole: ManageableRole,
    nextDepartment: string | null,
  ) => {
    setBusyMemberId(member.id)

    try {
      const updated = await api.users.updateAccess(member.id, {
        role: nextRole,
        department: nextDepartment,
      })
      setMembers((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setDepartmentDrafts((current) => {
        const next = { ...current }
        delete next[updated.id]
        return next
      })
      toast.success(
        'Access updated',
        `${updated.name} is now ${roleLabel(updated.role)}${updated.department ? ` in ${updated.department}` : ''}.`,
      )
    } catch (error) {
      toast.error('Access update failed', describeApiError(error))
    } finally {
      setBusyMemberId(null)
    }
  }

  const handleDeactivate = async () => {
    if (!pendingDeactivate) return

    setDeactivating(true)
    const succeeded = await updateMember(pendingDeactivate, { isActive: false })
    setDeactivating(false)

    if (succeeded) setPendingDeactivate(null)
  }

  const selfId = user?.userId ?? null
  const activeCount = members.filter((member) => member.isActive).length
  const adminCount = members.filter((member) => member.role === 'COMPANY_ADMIN').length

  return (
    <div className="reveal space-y-6">
      <PageHeader
        title="Team"
        description="Manage who can sign in to this workspace, their role and whether their access is active."
        actions={
          <>
            <Badge tone="neutral">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {members.length} {members.length === 1 ? 'member' : 'members'}
            </Badge>
            <Button
              size="sm"
              onClick={() => setShowForm(true)}
              disabled={showForm || loading}
              icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
            >
              Add member
            </Button>
          </>
        }
      />

      {loadError ? <ErrorNotice message={loadError} onRetry={() => void loadMembers()} /> : null}

      {showForm ? (
        <SectionCard
          title="Add team member"
          description="New members sign in with this email and password. Agentra does not send invitation emails."
          actions={
            <Button
              variant="ghost"
              size="sm"
              onClick={closeForm}
              disabled={creating}
              aria-label="Close add member form"
              icon={<X className="h-4 w-4" aria-hidden="true" />}
            >
              <span className="sr-only">Close</span>
            </Button>
          }
        >
          <form onSubmit={handleCreate} className="space-y-4" noValidate>
            {createError ? <ErrorNotice message={createError} /> : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="member-name" label="Full name" error={fieldErrors.name}>
                <input
                  id="member-name"
                  name="name"
                  type="text"
                  className={inputClass}
                  placeholder="Jordan Lee"
                  value={name}
                  maxLength={100}
                  autoComplete="off"
                  disabled={creating}
                  onChange={(event) => setName(event.target.value)}
                />
              </FormField>

              <FormField id="member-email" label="Work email" error={fieldErrors.email}>
                <input
                  id="member-email"
                  name="email"
                  type="email"
                  className={inputClass}
                  placeholder="jordan.lee@acme.example"
                  value={email}
                  maxLength={150}
                  autoComplete="off"
                  disabled={creating}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </FormField>

              <FormField
                id="member-password"
                label="Temporary password"
                error={fieldErrors.password}
                hint="8–72 characters. Share it securely with the new member."
              >
                <input
                  id="member-password"
                  name="password"
                  type="password"
                  className={inputClass}
                  placeholder="At least 8 characters"
                  value={password}
                  maxLength={72}
                  autoComplete="new-password"
                  disabled={creating}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </FormField>

              <FormField id="member-role" label="Role" hint={roleHint(role)}>
                <select
                  id="member-role"
                  name="role"
                  className={selectClass}
                  value={role}
                  disabled={creating}
                  onChange={(event) => setRole(event.target.value as ManageableRole)}
                >
                  <option value="EMPLOYEE">Employee</option>
                  <option value="MANAGER">Manager</option>
                  <option value="COMPANY_ADMIN">Company Admin</option>
                </select>
              </FormField>

              <FormField
                id="member-department"
                label="Department (optional)"
                error={fieldErrors.department}
                hint="Used for department-scoped document access (up to 100 characters)."
              >
                <input
                  id="member-department"
                  name="department"
                  type="text"
                  className={inputClass}
                  placeholder="Engineering"
                  value={department}
                  maxLength={100}
                  disabled={creating}
                  onChange={(event) => setDepartment(event.target.value)}
                />
              </FormField>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-hairline pt-4">
              <Button variant="secondary" onClick={closeForm} disabled={creating}>
                Cancel
              </Button>
              <Button
                type="submit"
                loading={creating}
                icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
              >
                Add member
              </Button>
            </div>
          </form>
        </SectionCard>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-hairline bg-paper">
        <header className="flex flex-col gap-1 border-b border-hairline px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-ink">Members</h2>
          <p className="text-xs text-ink-soft">
            {loading
              ? 'Loading workspace members…'
              : `${activeCount} active · ${adminCount} ${adminCount === 1 ? 'admin' : 'admins'}`}
          </p>
        </header>

        {loading ? (
          <InlineLoader label="Loading team members…" />
        ) : members.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" aria-hidden="true" />}
            title="No team members yet"
            description="Add employees so they can chat with the company agent and browse the knowledge base."
            action={
              <Button
                size="sm"
                onClick={() => setShowForm(true)}
                icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
              >
                Add member
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b border-hairline bg-stone/60">
                <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
                  <th scope="col" className="px-5 py-3">
                    Member
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Role
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Department
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Joined
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-hairline">
                {members.map((member) => {
                  const isSelf = member.id === selfId
                  const busy = busyMemberId === member.id
                  const currentDept = member.department ?? ''
                  const draftDept = departmentDrafts[member.id] ?? currentDept
                  const deptDirty = draftDept.trim() !== currentDept.trim()

                  return (
                    <tr key={member.id} className="align-top transition-colors duration-150 hover:bg-stone/40">
                      <td className="px-5 py-4">
                        <div className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-stone font-mono text-[11px] font-semibold text-ink-soft">
                            {initials(member.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-ink">{member.name}</span>
                              {isSelf ? <Badge tone="info">You</Badge> : null}
                              {member.oauthProvider === 'GOOGLE' ? <Badge tone="sky">Google</Badge> : null}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-ink-soft" title={member.email}>
                              {member.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        {isSelf ? (
                          <RoleBadge role={member.role} />
                        ) : (
                          <select
                            aria-label={`Role for ${member.name}`}
                            className={inlineSelectClass}
                            value={member.role}
                            disabled={busy}
                            onChange={(event) =>
                              void updateMemberAccess(
                                member,
                                event.target.value as ManageableRole,
                                member.department ?? null,
                              )
                            }
                          >
                            <option value="EMPLOYEE">Employee</option>
                            <option value="MANAGER">Manager</option>
                            <option value="COMPANY_ADMIN">Company Admin</option>
                          </select>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            aria-label={`Department for ${member.name}`}
                            className={inlineInputClass}
                            placeholder="None"
                            maxLength={100}
                            value={draftDept}
                            disabled={busy}
                            onChange={(event) =>
                              setDepartmentDrafts((current) => ({
                                ...current,
                                [member.id]: event.target.value,
                              }))
                            }
                          />
                          {deptDirty ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => {
                                const trimmed = draftDept.trim()
                                void updateMember(member, {
                                  department: trimmed ? trimmed : '',
                                })
                              }}
                            >
                              Save
                            </Button>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <Badge tone={member.isActive ? 'success' : 'neutral'}>
                            {member.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                          {busy ? <Spinner className="h-3.5 w-3.5 text-accent" /> : null}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs tabular-nums text-ink-soft">
                        {formatDate(member.createdAt)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end">
                          {isSelf ? (
                            <span className="text-xs text-ink-faint">Your account</span>
                          ) : member.isActive ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              className="text-crimson hover:bg-crimson-tint hover:text-crimson"
                              onClick={() => setPendingDeactivate(member)}
                            >
                              Deactivate
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              loading={busy}
                              className="text-sage hover:bg-sage-tint hover:text-sage"
                              onClick={() => void updateMember(member, { isActive: true })}
                              icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                            >
                              Reactivate
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-hairline bg-stone/60 px-4 py-3 text-xs leading-relaxed text-ink-soft">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" aria-hidden="true" />
        <p>
          Company admins manage documents, agent behaviour, AI credentials and team access.
          Managers can chat, read eligible documents and upload documents for their own department.
          Employees have read-only access to Public and Internal documents. Deactivated members
          cannot sign in, but their past chat messages are kept.
        </p>
      </div>

      <div className="flex items-start gap-2 text-xs leading-relaxed text-ink-faint">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <p>
          You cannot change your own role or deactivate your own account, so a workspace always
          keeps at least one active administrator.
        </p>
      </div>

      <ConfirmDialog
        open={pendingDeactivate !== null}
        title="Deactivate this member?"
        description={
          pendingDeactivate
            ? `${pendingDeactivate.name} will no longer be able to sign in until you reactivate them. An existing session stays valid until its access token expires (24 hours by default). Their chat history is kept.`
            : ''
        }
        confirmLabel="Deactivate member"
        loading={deactivating}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => {
          if (!deactivating) setPendingDeactivate(null)
        }}
      />
    </div>
  )
}

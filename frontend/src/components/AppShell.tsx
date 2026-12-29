import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { initials, roleLabel } from '../lib/format'
import { navItemsFor } from '../lib/navigation'
import { RoleBadge } from './Badge'
import { BrandMark } from './BrandMark'

export function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!mobileOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileOpen])

  if (!user) return null

  const items = navItemsFor(user.role)
  const activeItem = items.find(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
  )

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-sidebar text-white">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/[0.08] px-4">
        <BrandMark size="sm" />
        <div className="min-w-0">
          <p className="text-[15px] font-bold tracking-[-0.025em] text-white">Agentra</p>
          <p className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-blue-300/75">
            Enterprise AI
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="pressable ml-auto rounded-lg p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary" className="scrollbar-dark flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="px-2.5 pb-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#64748B]">
          {user.role === 'SUPER_ADMIN' ? 'Platform' : 'Workspace'}
        </p>

        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `pressable group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 ${
                isActive
                  ? 'sidebar-active text-white'
                  : 'text-[#94A3B8] hover:bg-white/[0.06] hover:text-white'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span
                    className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-gradient-to-b from-[#3B82F6] to-[#2DD4BF]"
                    aria-hidden="true"
                  />
                ) : null}
                <item.icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#60A5FA]' : 'text-[#64748B] group-hover:text-[#CBD5E1]'
                  }`}
                />
                <span className="min-w-0 truncate">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="shrink-0 border-t border-white/[0.08] p-3">
        <div className="rounded-xl border border-white/[0.08] bg-sidebar-elevated/90 p-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-xs font-semibold text-white ring-1 ring-inset ring-white/20">
              {initials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-white">{user.name}</p>
              <p className="truncate text-[11px] text-[#94A3B8]" title={user.email}>
                {user.email}
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5">
            <span className="truncate rounded-md bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-blue-200">
              {roleLabel(user.role)}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="pressable inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[#94A3B8] hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 w-64">{sidebar}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="dialog-backdrop absolute inset-0 h-full w-full bg-[#0B1220]/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="drawer-panel relative h-full w-64 shadow-2xl">{sidebar}</div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="chrome-header sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-md sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="pressable rounded-lg p-2 text-ink-secondary hover:bg-surface-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-[-0.01em] text-ink">
              {activeItem?.label ?? 'Agentra'}
            </p>
            <p className="hidden truncate text-xs text-ink-muted sm:block">
              {activeItem?.description ?? roleLabel(user.role)}
            </p>
          </div>

          <div className="hidden items-center gap-2.5 sm:flex">
            <span className="max-w-[12rem] truncate text-xs font-medium text-ink-secondary">
              {user.name}
            </span>
            <RoleBadge role={user.role} />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div key={location.pathname} className="page-enter mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

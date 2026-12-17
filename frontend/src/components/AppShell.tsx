import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { initials, roleLabel } from '../lib/format'
import { navItemsFor } from '../lib/navigation'
import { RoleBadge } from './Badge'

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
    <div className="flex h-full flex-col border-r border-hairline bg-stone">
      <div className="flex h-16 items-center gap-3 border-b border-hairline px-5">
        <span
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-md bg-ink font-display text-lg font-semibold leading-none text-paper"
        >
          A
        </span>
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold leading-tight tracking-[-0.025em] text-ink">
            Agentra
          </p>
          <p className="truncate text-[10px] font-medium uppercase tracking-[0.18em] text-ink-faint">
            AI Agent Platform
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="ml-auto rounded-md p-1.5 text-ink-soft transition-colors duration-150 hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary" className="scrollbar-slim flex-1 overflow-y-auto py-5">
        <p className="px-5 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-faint">
          {user.role === 'SUPER_ADMIN' ? 'Platform' : 'Workspace'}
        </p>

        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `group flex items-start gap-3 border-l-2 py-2.5 pl-4 pr-4 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                isActive
                  ? 'border-accent bg-paper text-ink'
                  : 'border-transparent text-ink-soft hover:bg-paper/70 hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <item.icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isActive ? 'text-accent' : 'text-ink-faint group-hover:text-ink-soft'
                  }`}
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium leading-snug">{item.label}</span>
                  <span className="mt-0.5 block truncate text-xs text-ink-faint">
                    {item.description}
                  </span>
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-hairline p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper font-mono text-[11px] font-semibold text-ink">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{user.name}</p>
            <p className="truncate text-xs text-ink-soft">{user.email}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <RoleBadge role={user.role} />
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-ink-soft transition-colors duration-150 hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-paper">
      <aside className="hidden w-72 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 w-72">{sidebar}</div>
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute inset-0 h-full w-full bg-ink/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative h-full w-72">{sidebar}</div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-hairline bg-paper px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-2 text-ink-soft transition-colors duration-150 hover:bg-stone hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">
              {activeItem?.label ?? 'Agentra'}
            </p>
            <p className="truncate text-xs text-ink-soft">
              {activeItem?.description ?? roleLabel(user.role)}
            </p>
          </div>

          <div className="hidden items-center gap-2.5 sm:flex">
            <span className="text-xs text-ink-soft">{user.name}</span>
            <RoleBadge role={user.role} />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <div className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

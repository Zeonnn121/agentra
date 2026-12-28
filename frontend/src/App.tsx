import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { AppShell } from './components/AppShell'
import { ProtectedRoute } from './components/ProtectedRoute'
import { RoleGuard } from './components/RoleGuard'
import { homePathFor } from './lib/navigation'
import { LoginPage } from './pages/LoginPage'
import { RegisterCompanyPage } from './pages/RegisterCompanyPage'
import { ChatPage } from './pages/ChatPage'
import { DocumentsPage } from './pages/DocumentsPage'
import { AgentSettingsPage } from './pages/AgentSettingsPage'
import { AiConfigPage } from './pages/AiConfigPage'
import { CompanyOverviewPage } from './pages/CompanyOverviewPage'
import { McpServersPage } from './pages/McpServersPage'
import { TeamPage } from './pages/TeamPage'
import { CompaniesPage } from './pages/CompaniesPage'
import { AnalyticsAuditPage } from './pages/AnalyticsAuditPage'

function HomeRedirect() {
  const { user } = useAuth()

  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={homePathFor(user.role)} replace />
}

function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-slate-100 px-4 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg">
        <Sparkles className="h-6 w-6" aria-hidden="true" />
      </span>
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">404</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Page not found</h1>
        <p className="mt-1 text-sm text-slate-500">
          The page you are looking for does not exist or you no longer have access to it.
        </p>
      </div>
      <Link
        to="/"
        className="inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-500"
      >
        Back to workspace
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register-company" element={<RegisterCompanyPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route index element={<HomeRedirect />} />

                <Route element={<RoleGuard roles={['COMPANY_ADMIN', 'MANAGER', 'EMPLOYEE']} />}>
                  <Route path="chat" element={<ChatPage />} />
                  <Route path="documents" element={<DocumentsPage />} />
                </Route>

                <Route element={<RoleGuard roles={['COMPANY_ADMIN']} />}>
                  <Route path="analytics" element={<AnalyticsAuditPage />} />
                  <Route path="team" element={<TeamPage />} />
                  <Route path="agent" element={<AgentSettingsPage />} />
                  <Route path="ai-config" element={<AiConfigPage />} />
                  <Route path="mcp-servers" element={<McpServersPage />} />
                  <Route path="company" element={<CompanyOverviewPage />} />
                </Route>

                <Route element={<RoleGuard roles={['SUPER_ADMIN']} />}>
                  <Route path="admin/companies" element={<CompaniesPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

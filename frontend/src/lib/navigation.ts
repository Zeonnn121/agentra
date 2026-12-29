import {
  BarChart3,
  Bot,
  Building2,
  FileText,
  KeyRound,
  LayoutDashboard,
  MessageSquare,
  Plug,
  Users,
} from 'lucide-react'
import type { ComponentType } from 'react'
import type { Role } from '../types'

export interface NavItem {
  to: string
  label: string
  description: string
  icon: ComponentType<{ className?: string }>
}

const DASHBOARD: NavItem = {
  to: '/company',
  label: 'Dashboard',
  description: 'Workspace health, usage and activity',
  icon: LayoutDashboard,
}

const CHAT: NavItem = {
  to: '/chat',
  label: 'AI Chat',
  description: 'Ask your grounded company agent',
  icon: MessageSquare,
}

const DOCUMENTS: NavItem = {
  to: '/documents',
  label: 'Knowledge Base',
  description: 'Documents, URLs and RBAC access',
  icon: FileText,
}

const ANALYTICS_AUDIT: NavItem = {
  to: '/analytics',
  label: 'Analytics & Audit',
  description: 'Usage metrics and security events',
  icon: BarChart3,
}

const TEAM: NavItem = {
  to: '/team',
  label: 'Team',
  description: 'Members, roles and departments',
  icon: Users,
}

const AGENT: NavItem = {
  to: '/agent',
  label: 'Agent & Widget',
  description: 'Prompts, embed key and web widget',
  icon: Bot,
}

const AI_CONFIG: NavItem = {
  to: '/ai-config',
  label: 'AI Providers',
  description: 'BYOK models and encrypted keys',
  icon: KeyRound,
}

const MCP_SERVERS: NavItem = {
  to: '/mcp-servers',
  label: 'MCP Integrations',
  description: 'External servers and live tools',
  icon: Plug,
}

const COMPANIES: NavItem = {
  to: '/admin/companies',
  label: 'Companies',
  description: 'Every registered tenant',
  icon: Building2,
}

export function navItemsFor(role: Role): NavItem[] {
  if (role === 'SUPER_ADMIN') return [COMPANIES]
  if (role === 'COMPANY_ADMIN') {
    return [DASHBOARD, CHAT, DOCUMENTS, ANALYTICS_AUDIT, TEAM, AI_CONFIG, MCP_SERVERS, AGENT]
  }
  return [CHAT, DOCUMENTS]
}

export function homePathFor(role: Role): string {
  if (role === 'SUPER_ADMIN') return COMPANIES.to
  if (role === 'COMPANY_ADMIN') return DASHBOARD.to
  return CHAT.to
}

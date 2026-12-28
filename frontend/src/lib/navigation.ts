import { BarChart3, Bot, Building2, FileText, KeyRound, MessageSquare, Plug, Users } from 'lucide-react'
import type { ComponentType } from 'react'
import type { Role } from '../types'

export interface NavItem {
  to: string
  label: string
  description: string
  icon: ComponentType<{ className?: string }>
}

const CHAT: NavItem = {
  to: '/chat',
  label: 'Chat',
  description: 'Ask your company agent',
  icon: MessageSquare,
}

const DOCUMENTS: NavItem = {
  to: '/documents',
  label: 'Documents',
  description: 'Knowledge base and ingestion status',
  icon: FileText,
}

const TEAM: NavItem = {
  to: '/team',
  label: 'Team',
  description: 'Members, roles and access',
  icon: Users,
}

const AGENT: NavItem = {
  to: '/agent',
  label: 'Agent Settings',
  description: 'Name, system prompt and availability',
  icon: Bot,
}

const AI_CONFIG: NavItem = {
  to: '/ai-config',
  label: 'AI Config (BYOK)',
  description: 'Gemini API key and model',
  icon: KeyRound,
}

const MCP_SERVERS: NavItem = {
  to: '/mcp-servers',
  label: 'MCP Servers',
  description: 'External tool integrations',
  icon: Plug,
}

const COMPANY: NavItem = {
  to: '/company',
  label: 'Company Overview',
  description: 'Workspace details and usage',
  icon: Building2,
}

const ANALYTICS_AUDIT: NavItem = {
  to: '/analytics',
  label: 'Analytics & Audit',
  description: 'Usage metrics and security log',
  icon: BarChart3,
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
    return [CHAT, DOCUMENTS, ANALYTICS_AUDIT, TEAM, AGENT, AI_CONFIG, MCP_SERVERS, COMPANY]
  }
  return [CHAT, DOCUMENTS]
}

export function homePathFor(role: Role): string {
  return role === 'SUPER_ADMIN' ? COMPANIES.to : CHAT.to
}

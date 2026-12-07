export type Role = 'SUPER_ADMIN' | 'COMPANY_ADMIN' | 'EMPLOYEE'

export type DocumentStatus = 'UPLOADED' | 'PROCESSING' | 'COMPLETED' | 'FAILED'

export type FileType = 'PDF' | 'TXT' | 'MD'

/** Profile kept in the browser after a successful sign-in. */
export interface SessionUser {
  userId: string | null
  companyId: string | null
  name: string
  email: string
  role: Role
}

/** GET /api/auth/me */
export interface AuthenticatedUser {
  userId: string | null
  companyId: string | null
  email: string | null
  role: Role
}

/** Shape of `user` inside POST /api/auth/login */
export interface TenantUserProfile {
  id: string
  companyId: string
  name: string
  email: string
  role: Role
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/** POST /api/auth/login */
export interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresInMs: number
  user: TenantUserProfile
}

/** POST /api/super-admin/login */
export interface SuperAdminLoginResponse {
  accessToken: string
  tokenType: string
  expiresInMs: number
  username: string
  role: Role
}

/** POST /api/auth/register */
export interface RegisterAdminPayload {
  companyId: string
  name: string
  email: string
  password: string
  role: 'COMPANY_ADMIN'
}

export interface RegisteredUser {
  id: string
  companyId: string
  name: string
  email: string
  role: Role
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/** POST /api/users */
export interface CreateTeamMemberPayload {
  name: string
  email: string
  password: string
  role: 'COMPANY_ADMIN' | 'EMPLOYEE'
}

/** PATCH /api/users/{id} — omitted fields stay unchanged. */
export interface UpdateTeamMemberPayload {
  name?: string
  role?: 'COMPANY_ADMIN' | 'EMPLOYEE'
  isActive?: boolean
}

/** GET /api/companies, GET /api/companies/me */
export interface Company {
  id: string
  name: string
  slug: string
  createdAt: string
  updatedAt: string
}

/** POST /api/companies */
export interface CreateCompanyPayload {
  name: string
  slug: string
}

export interface RegisterCompanyResponse {
  company: Company
  defaultAgent: AgentSummary
}

/** GET /api/agents/me, PATCH /api/agents/me */
export interface AgentSummary {
  id: string
  name: string
  isActive: boolean
  embedKey: string
  allowedOrigins: string
  /** Not returned by the current backend summary, but forward compatible. */
  systemPrompt?: string
}

export interface UpdateAgentPayload {
  name: string
  systemPrompt: string
  isActive: boolean
}

/** GET /api/ai-config/gemini, PUT /api/ai-config/gemini */
export interface AiConfig {
  id: string
  companyId: string
  provider: string
  modelName: string
  apiKeyConfigured: boolean
  createdAt: string
  updatedAt: string
}

export interface UpsertAiConfigPayload {
  apiKey: string
  modelName: string
}

/** GET /api/documents, GET /api/documents/{id} */
export interface DocumentRecord {
  id: string
  companyId: string
  uploadedBy: string
  fileName: string
  contentType: string
  fileType: FileType | string
  fileSize: number
  storagePath: string
  status: DocumentStatus
  errorMessage: string | null
  createdAt: string
  updatedAt: string
}

/** POST /api/chat */
export interface SourceCitation {
  documentId: string
  fileName: string
  pageNumber: number
  similarityScore: number
}

export interface ChatResponse {
  companyId: string
  agentId: string
  agentName: string
  modelUsed: string
  reply: string
  grounded: boolean
  sources: SourceCitation[]
  timestamp: string
}

/** Standard backend error body for all 4xx/5xx responses. */
export interface ApiErrorPayload {
  timestamp: string
  status: number
  error: string
  message: string
  path: string
  validationErrors?: Record<string, string>
}

export type ToastVariant = 'success' | 'error' | 'info'

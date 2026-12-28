export type Role = 'SUPER_ADMIN' | 'COMPANY_ADMIN' | 'MANAGER' | 'EMPLOYEE'

export type ManageableRole = 'COMPANY_ADMIN' | 'MANAGER' | 'EMPLOYEE'

export type DocumentStatus = 'UPLOADED' | 'PROCESSING' | 'COMPLETED' | 'FAILED'

export type DocumentAccessLevel = 'PUBLIC' | 'INTERNAL' | 'MANAGER' | 'ADMIN_ONLY'

export type AgentAuthMode = 'PUBLIC' | 'EMPLOYEE_ONLY' | 'HYBRID'

export type FileType = 'PDF' | 'DOCX' | 'TXT' | 'MD' | 'CSV' | 'URL'

export type DocumentSourceType = 'FILE' | 'URL'

/** Profile kept in the browser after a successful sign-in. */
export interface SessionUser {
  userId: string | null
  companyId: string | null
  name: string
  email: string
  role: Role
  department?: string | null
  oauthProvider?: string | null
}

/** GET /api/auth/me */
export interface AuthenticatedUser {
  userId: string | null
  companyId: string | null
  email: string | null
  role: Role
}

/** Shape of `user` inside POST /api/auth/login and POST /api/auth/oauth/google */
export interface TenantUserProfile {
  id: string
  companyId: string
  name: string
  email: string
  role: Role
  department: string | null
  oauthProvider: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/** POST /api/auth/login and POST /api/auth/oauth/google */
export interface LoginResponse {
  accessToken: string
  tokenType: string
  expiresInMs: number
  user: TenantUserProfile
}

/** POST /api/auth/oauth/google */
export interface GoogleOAuthPayload {
  idToken: string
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
  role: ManageableRole
}

export interface RegisteredUser {
  id: string
  companyId: string
  name: string
  email: string
  role: Role
  department: string | null
  oauthProvider: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/** POST /api/users */
export interface CreateTeamMemberPayload {
  name: string
  email: string
  password: string
  role: ManageableRole
  department?: string | null
}

/** PATCH /api/users/{id} — omitted fields stay unchanged. */
export interface UpdateTeamMemberPayload {
  name?: string
  role?: ManageableRole
  department?: string | null
  isActive?: boolean
}

/** PATCH /api/users/{userId}/access */
export interface UpdateUserAccessPayload {
  role: ManageableRole
  department?: string | null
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
  companyId?: string
  name: string
  isActive: boolean
  embedKey: string
  allowedOrigins: string | null
  authMode?: AgentAuthMode
  systemPrompt?: string
  createdAt?: string
  updatedAt?: string
}

export interface UpdateAgentPayload {
  name: string
  systemPrompt: string
  isActive: boolean
  allowedOrigins?: string
  authMode?: AgentAuthMode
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
  accessLevel: DocumentAccessLevel
  minClearanceLevel: number
  department: string | null
  ownerUserId: string | null
  sourceType?: DocumentSourceType
  sourceUrl?: string | null
  errorMessage: string | null
  createdAt: string
  updatedAt: string
}

/** POST /api/documents/url */
export interface IngestUrlPayload {
  url: string
  title?: string
  accessLevel?: DocumentAccessLevel
  department?: string
  ownerUserId?: string
}

/** Optional RBAC metadata for POST /api/documents/upload */
export interface UploadDocumentOptions {
  accessLevel?: DocumentAccessLevel
  department?: string
  ownerUserId?: string
}

/** PATCH /api/documents/{id}/access */
export interface UpdateDocumentAccessPayload {
  accessLevel: DocumentAccessLevel
  department?: string | null
  ownerUserId?: string | null
}

/** POST /api/chat */
export interface SourceCitation {
  documentId: string
  fileName: string
  pageNumber: number
  similarityScore: number
}

export interface ChatResponse {
  sessionId: string
  companyId: string
  agentId: string
  agentName: string
  modelUsed: string
  reply: string
  grounded: boolean
  sources: SourceCitation[]
  timestamp: string
}

/** GET /api/chat/sessions */
export interface ChatSessionSummary {
  id: string
  agentId: string
  title: string
  createdAt: string
  updatedAt: string
}

/** GET /api/chat/sessions/{sessionId}/messages */
export type MessageFeedbackValue = 'UP' | 'DOWN' | 'NONE'
export type MessageFeedbackState = 'UP' | 'DOWN' | null

export interface MessageFeedbackResponse {
  messageId: string
  feedback: MessageFeedbackState
}

export interface ChatMessageRecord {
  id: string
  role: 'USER' | 'ASSISTANT' | string
  content: string
  sources: SourceCitation[]
  feedback?: MessageFeedbackState
  feedbackComment?: string | null
  totalTokens?: number | null
  latencyMs?: number | null
  createdAt: string
}

/** GET /api/admin/analytics */
export interface DailyVolumePoint {
  date: string
  messageCount: number
  totalTokens: number
}

export interface TopCitedDocument {
  documentId: string | null
  fileName: string
  citationCount: number
}

export interface AdminAnalyticsResponse {
  days: number
  totalSessions: number
  totalMessages: number
  totalPromptTokens: number
  totalCompletionTokens: number
  totalTokens: number
  avgLatencyMs: number
  thumbsUpCount: number
  thumbsDownCount: number
  thumbsUpRate: number | null
  dailyVolume: DailyVolumePoint[]
  topCitedDocuments: TopCitedDocument[]
}

export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'OAUTH_LOGIN_SUCCESS'
  | 'DOCUMENT_UPLOADED'
  | 'DOCUMENT_URL_INGESTED'
  | 'DOCUMENT_ACCESS_CHANGED'
  | 'DOCUMENT_DELETED'
  | 'USER_ROLE_CHANGED'
  | 'RATE_LIMIT_BLOCKED'

/** GET /api/admin/audit-logs */
export interface AuditLogRecord {
  id: string
  companyId: string | null
  actorUserId: string | null
  actorEmail: string | null
  actorRole: string | null
  action: AuditAction | string
  resourceType: string | null
  resourceId: string | null
  ipAddress: string | null
  detailsJson: string | null
  createdAt: string
}

export interface AuditLogPageResponse {
  content: AuditLogRecord[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

/** GET /api/widget/{embedKey}/config */
export interface WidgetConfigResponse {
  agentName: string
  active: boolean
  authMode: AgentAuthMode
  googleClientId?: string | null
}

/** POST /api/widget/{embedKey}/chat */
export interface WidgetChatResponse {
  sessionId: string
  agentName: string
  reply: string
  grounded: boolean
  sources: SourceCitation[]
  timestamp: string
}

/** GET /api/mcp-servers, POST /api/mcp-servers, PATCH /api/mcp-servers/{serverId} */
export interface McpServerRecord {
  id: string
  companyId: string
  name: string
  serverUrl: string
  hasAuthHeader: boolean
  allowInPublicWidget: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CreateMcpServerPayload {
  name: string
  serverUrl: string
  authHeader?: string
  allowInPublicWidget?: boolean
  isActive?: boolean
}

export interface UpdateMcpServerPayload {
  name?: string
  serverUrl?: string
  authHeader?: string
  clearAuthHeader?: boolean
  allowInPublicWidget?: boolean
  isActive?: boolean
}

/** POST /api/mcp-servers/{serverId}/test */
export interface McpTestResult {
  serverId: string
  serverName: string
  reachable: boolean
  toolCount: number
  discoveredTools: string[]
  error: string | null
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

import { clearSession, getToken } from './session'
import type {
  AdminAnalyticsResponse,
  AgentSummary,
  AiConfig,
  ApiErrorPayload,
  AuditLogPageResponse,
  AuthenticatedUser,
  ChatMessageRecord,
  ChatResponse,
  ChatSessionSummary,
  Company,
  CreateCompanyPayload,
  CreateMcpServerPayload,
  CreateTeamMemberPayload,
  DocumentRecord,
  GoogleOAuthPayload,
  IngestUrlPayload,
  LoginResponse,
  McpServerRecord,
  McpTestResult,
  MessageFeedbackResponse,
  MessageFeedbackValue,
  RegisterAdminPayload,
  RegisterCompanyResponse,
  RegisteredUser,
  SourceCitation,
  SuperAdminLoginResponse,
  TenantUserProfile,
  UpdateAgentPayload,
  UpdateDocumentAccessPayload,
  UpdateMcpServerPayload,
  UpdateTeamMemberPayload,
  UpdateUserAccessPayload,
  UploadDocumentOptions,
  UpsertAiConfigPayload,
  WidgetChatResponse,
  WidgetConfigResponse,
} from '../types'

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080').replace(/\/+$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly validationErrors: Record<string, string>

  constructor(message: string, status: number, validationErrors: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.validationErrors = validationErrors
  }
}

export function describeApiError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}

type UnauthorizedListener = () => void

let unauthorizedListener: UnauthorizedListener | null = null

/** Registered by AuthContext so a 401 can drop the in-memory session too. */
export function setUnauthorizedListener(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

interface RequestOptions {
  method?: HttpMethod
  body?: unknown
  formData?: FormData
  signal?: AbortSignal
  /** Optional explicit bearer token (e.g. for widget endpoints). */
  bearerToken?: string
  /** Omit automatically attaching the workspace session token. */
  omitAuthToken?: boolean
  /** Login endpoints should report bad credentials instead of triggering a redirect. */
  skipUnauthorizedHandling?: boolean
}

function fallbackMessage(status: number): string {
  if (status === 400) return 'The request was rejected. Check the submitted values.'
  if (status === 403) return 'You do not have permission to perform this action.'
  if (status === 404) return 'The requested resource was not found.'
  if (status === 409) return 'That record already exists.'
  if (status === 413) return 'The uploaded file is larger than the 10 MB limit.'
  if (status >= 500) return 'The Agentra API ran into an unexpected error.'
  return 'The request could not be completed.'
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = options.bearerToken ?? (options.omitAuthToken ? null : getToken())
  if (token) headers.Authorization = `Bearer ${token}`

  let body: BodyInit | undefined

  if (options.formData) {
    // Intentionally no Content-Type: the browser must set the multipart boundary itself.
    body = options.formData
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let response: Response

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? (body ? 'POST' : 'GET'),
      headers,
      body,
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(
      `Could not reach the Agentra API at ${API_BASE_URL}. Make sure the backend is running and VITE_API_BASE_URL is correct.`,
      0,
    )
  }

  if (response.status === 204) {
    return undefined as T
  }

  const rawBody = await response.text()
  let payload: unknown = null

  if (rawBody) {
    try {
      payload = JSON.parse(rawBody) as unknown
    } catch {
      payload = rawBody
    }
  }

  if (!response.ok) {
    const errorPayload: Partial<ApiErrorPayload> =
      payload !== null && typeof payload === 'object' ? (payload as Partial<ApiErrorPayload>) : {}

    const message =
      typeof errorPayload.message === 'string' && errorPayload.message.trim()
        ? errorPayload.message
        : fallbackMessage(response.status)

    const validationErrors =
      errorPayload.validationErrors && typeof errorPayload.validationErrors === 'object'
        ? errorPayload.validationErrors
        : {}

    if (response.status === 401 && !options.skipUnauthorizedHandling) {
      clearSession()
      unauthorizedListener?.()
    }

    throw new ApiError(message, response.status, validationErrors)
  }

  return payload as T
}

export interface ChatStreamDoneEvent {
  messageId?: string
  sessionId?: string
  companyId?: string
  agentId?: string
  agentName?: string
  modelName?: string
  usedRag?: boolean
  sources?: SourceCitation[]
  promptTokens?: number
  completionTokens?: number
  totalTokens?: number
  latencyMs?: number
  timestamp?: string
}

export interface ChatStreamCallbacks {
  signal?: AbortSignal
  onStatus?: (message: string) => void
  onToken?: (text: string) => void
  onDone?: (payload: ChatStreamDoneEvent) => void
  onError?: (message: string) => void
}

function parseSseFrame(rawFrame: string): { event: string; data: unknown } | null {
  let eventName = 'message'
  const dataLines: string[] = []

  for (const line of rawFrame.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim()
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim())
    }
  }

  if (dataLines.length === 0) return null
  const rawData = dataLines.join('\n')
  try {
    return { event: eventName, data: JSON.parse(rawData) as unknown }
  } catch {
    return { event: eventName, data: { message: rawData } }
  }
}

async function streamChatRequest(
  message: string,
  sessionId: string | null | undefined,
  callbacks: ChatStreamCallbacks,
): Promise<void> {
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'Content-Type': 'application/json',
  }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/api/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(sessionId ? { message, sessionId } : { message }),
      signal: callbacks.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(
      `Could not reach the Agentra API at ${API_BASE_URL}. Make sure the backend is running and VITE_API_BASE_URL is correct.`,
      0,
    )
  }

  if (!response.ok) {
    const rawBody = await response.text()
    let payload: Partial<ApiErrorPayload> & { retryAfterSeconds?: number } = {}
    if (rawBody) {
      try {
        payload = JSON.parse(rawBody) as Partial<ApiErrorPayload> & { retryAfterSeconds?: number }
      } catch {
        // Non-JSON error body
      }
    }

    if (response.status === 401) {
      clearSession()
      unauthorizedListener?.()
    }

    if (response.status === 429) {
      const retryHeader = response.headers.get('Retry-After')
      const waitSeconds = retryHeader
        ? Number.parseInt(retryHeader, 10)
        : payload.retryAfterSeconds ?? 0
      const rateMsg =
        Number.isFinite(waitSeconds) && waitSeconds > 0
          ? `Rate limit exceeded. Please wait ${waitSeconds} seconds and try again.`
          : typeof payload.message === 'string' && payload.message.trim()
            ? payload.message
            : 'Rate limit exceeded. Please wait a few seconds and try again.'
      throw new ApiError(rateMsg, 429)
    }

    const messageText =
      typeof payload.message === 'string' && payload.message.trim()
        ? payload.message
        : fallbackMessage(response.status)
    throw new ApiError(messageText, response.status, payload.validationErrors ?? {})
  }

  if (!response.body) {
    throw new ApiError('Streaming is not supported in this browser.', 0)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  const handleFrame = (frame: { event: string; data: unknown } | null) => {
    if (!frame) return
    const dataObj =
      frame.data !== null && typeof frame.data === 'object'
        ? (frame.data as Record<string, unknown>)
        : {}

    if (frame.event === 'status') {
      if (typeof dataObj.message === 'string') {
        callbacks.onStatus?.(dataObj.message)
      }
    } else if (frame.event === 'token') {
      if (typeof dataObj.text === 'string' && dataObj.text.length > 0) {
        callbacks.onToken?.(dataObj.text)
      }
    } else if (frame.event === 'done') {
      callbacks.onDone?.(dataObj as unknown as ChatStreamDoneEvent)
    } else if (frame.event === 'error') {
      const errMsg =
        typeof dataObj.message === 'string' && dataObj.message.trim()
          ? dataObj.message
          : 'Unable to complete response.'
      callbacks.onError?.(errMsg)
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      buffer += decoder.decode()
      const trailing = buffer.trim()
      if (trailing) handleFrame(parseSseFrame(trailing))
      break
    }

    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split(/\r?\n\r?\n/)
    buffer = parts.pop() ?? ''

    for (const part of parts) {
      if (part.trim()) handleFrame(parseSseFrame(part))
    }
  }
}

export const api = {
  auth: {
    login: (payload: { email: string; password: string }) =>
      request<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: payload,
        skipUnauthorizedHandling: true,
      }),
    googleLogin: (payload: GoogleOAuthPayload) =>
      request<LoginResponse>('/api/auth/oauth/google', {
        method: 'POST',
        body: payload,
        skipUnauthorizedHandling: true,
      }),
    register: (payload: RegisterAdminPayload) =>
      request<RegisteredUser>('/api/auth/register', {
        method: 'POST',
        body: payload,
        skipUnauthorizedHandling: true,
      }),
    me: (signal?: AbortSignal) => request<AuthenticatedUser>('/api/auth/me', { signal }),
  },

  users: {
    list: (signal?: AbortSignal) => request<TenantUserProfile[]>('/api/users', { signal }),
    create: (payload: CreateTeamMemberPayload) =>
      request<TenantUserProfile>('/api/users', { method: 'POST', body: payload }),
    update: (userId: string, payload: UpdateTeamMemberPayload) =>
      request<TenantUserProfile>(`/api/users/${userId}`, { method: 'PATCH', body: payload }),
    updateAccess: (userId: string, payload: UpdateUserAccessPayload) =>
      request<TenantUserProfile>(`/api/users/${userId}/access`, { method: 'PATCH', body: payload }),
  },

  superAdmin: {
    login: (payload: { username: string; password: string }) =>
      request<SuperAdminLoginResponse>('/api/super-admin/login', {
        method: 'POST',
        body: payload,
        skipUnauthorizedHandling: true,
      }),
  },

  companies: {
    create: (payload: CreateCompanyPayload) =>
      request<RegisterCompanyResponse>('/api/companies', { method: 'POST', body: payload }),
    list: (signal?: AbortSignal) => request<Company[]>('/api/companies', { signal }),
    me: (signal?: AbortSignal) => request<Company>('/api/companies/me', { signal }),
  },

  agents: {
    me: (signal?: AbortSignal) => request<AgentSummary>('/api/agents/me', { signal }),
    updateMe: (payload: UpdateAgentPayload) =>
      request<AgentSummary>('/api/agents/me', { method: 'PATCH', body: payload }),
  },

  aiConfig: {
    getGemini: (signal?: AbortSignal) => request<AiConfig>('/api/ai-config/gemini', { signal }),
    saveGemini: (payload: UpsertAiConfigPayload) =>
      request<AiConfig>('/api/ai-config/gemini', { method: 'PUT', body: payload }),
  },

  mcpServers: {
    list: (signal?: AbortSignal) => request<McpServerRecord[]>('/api/mcp-servers', { signal }),
    create: (payload: CreateMcpServerPayload) =>
      request<McpServerRecord>('/api/mcp-servers', { method: 'POST', body: payload }),
    update: (serverId: string, payload: UpdateMcpServerPayload) =>
      request<McpServerRecord>(`/api/mcp-servers/${serverId}`, { method: 'PATCH', body: payload }),
    test: (serverId: string) =>
      request<McpTestResult>(`/api/mcp-servers/${serverId}/test`, { method: 'POST' }),
    remove: (serverId: string) =>
      request<void>(`/api/mcp-servers/${serverId}`, { method: 'DELETE' }),
  },

  documents: {
    list: (signal?: AbortSignal) => request<DocumentRecord[]>('/api/documents', { signal }),
    get: (documentId: string, signal?: AbortSignal) =>
      request<DocumentRecord>(`/api/documents/${documentId}`, { signal }),
    upload: (file: File, options?: UploadDocumentOptions) => {
      const formData = new FormData()
      formData.append('file', file)
      if (options?.accessLevel) formData.append('accessLevel', options.accessLevel)
      if (options?.department?.trim()) formData.append('department', options.department.trim())
      if (options?.ownerUserId?.trim()) formData.append('ownerUserId', options.ownerUserId.trim())
      return request<DocumentRecord>('/api/documents/upload', { method: 'POST', formData })
    },
    ingestUrl: (payload: IngestUrlPayload) =>
      request<DocumentRecord>('/api/documents/url', { method: 'POST', body: payload }),
    updateAccess: (documentId: string, payload: UpdateDocumentAccessPayload) =>
      request<DocumentRecord>(`/api/documents/${documentId}/access`, {
        method: 'PATCH',
        body: payload,
      }),
    reprocess: (documentId: string) =>
      request<DocumentRecord>(`/api/documents/${documentId}/reprocess`, { method: 'POST' }),
    remove: (documentId: string) =>
      request<void>(`/api/documents/${documentId}`, { method: 'DELETE' }),
  },

  chat: {
    send: (message: string, sessionId?: string | null) =>
      request<ChatResponse>('/api/chat', {
        method: 'POST',
        body: sessionId ? { message, sessionId } : { message },
      }),
    stream: (
      message: string,
      sessionId: string | null | undefined,
      callbacks: ChatStreamCallbacks,
    ) => streamChatRequest(message, sessionId, callbacks),
    listSessions: (signal?: AbortSignal) =>
      request<ChatSessionSummary[]>('/api/chat/sessions', { signal }),
    getSessionMessages: (sessionId: string, signal?: AbortSignal) =>
      request<ChatMessageRecord[]>(`/api/chat/sessions/${sessionId}/messages`, { signal }),
    deleteSession: (sessionId: string) =>
      request<void>(`/api/chat/sessions/${sessionId}`, { method: 'DELETE' }),
    clearSessions: () => request<void>('/api/chat/sessions', { method: 'DELETE' }),
    submitFeedback: (
      messageId: string,
      payload: { feedback: MessageFeedbackValue; comment?: string },
    ) =>
      request<MessageFeedbackResponse>(`/api/chat/messages/${messageId}/feedback`, {
        method: 'POST',
        body: payload,
      }),
  },

  admin: {
    analytics: (days = 30, signal?: AbortSignal) =>
      request<AdminAnalyticsResponse>(`/api/admin/analytics?days=${encodeURIComponent(days)}`, {
        signal,
      }),
    auditLogs: (
      params?: { action?: string; page?: number; size?: number },
      signal?: AbortSignal,
    ) => {
      const search = new URLSearchParams()
      if (params?.action) search.set('action', params.action)
      if (params?.page !== undefined) search.set('page', String(params.page))
      if (params?.size !== undefined) search.set('size', String(params.size))
      const qs = search.toString()
      return request<AuditLogPageResponse>(`/api/admin/audit-logs${qs ? `?${qs}` : ''}`, {
        signal,
      })
    },
  },

  widget: {
    config: (embedKey: string, signal?: AbortSignal) =>
      request<WidgetConfigResponse>(`/api/widget/${encodeURIComponent(embedKey)}/config`, {
        signal,
        omitAuthToken: true,
        skipUnauthorizedHandling: true,
      }),
    chat: (
      embedKey: string,
      message: string,
      options?: { bearerToken?: string; sessionId?: string; visitorToken?: string },
    ) =>
      request<WidgetChatResponse>(`/api/widget/${encodeURIComponent(embedKey)}/chat`, {
        method: 'POST',
        body: {
          message,
          ...(options?.sessionId ? { sessionId: options.sessionId } : {}),
          ...(options?.visitorToken ? { visitorToken: options.visitorToken } : {}),
        },
        bearerToken: options?.bearerToken,
        omitAuthToken: !options?.bearerToken,
        skipUnauthorizedHandling: true,
      }),
  },
}

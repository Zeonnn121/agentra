import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  AlertTriangle,
  Bot,
  MessageSquarePlus,
  PanelLeft,
  RefreshCw,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, ApiError, describeApiError } from '../lib/api'
import { formatTimeAgo, initials, pluralize } from '../lib/format'
import { BrandMark } from '../components/BrandMark'
import { Button } from '../components/Button'
import { Badge, GroundedBadge } from '../components/Badge'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice } from '../components/FormField'
import { InlineLoader, Spinner } from '../components/Spinner'
import { SourceCitations } from '../components/SourceCitations'
import type {
  AgentSummary,
  ChatSessionSummary,
  MessageFeedbackState,
  MessageFeedbackValue,
  SourceCitation,
} from '../types'

interface ChatEntry {
  id: string
  serverMessageId?: string
  role: 'user' | 'assistant'
  content: string
  grounded?: boolean
  sources?: SourceCitation[]
  agentName?: string
  modelUsed?: string
  timestamp?: string
  failed?: boolean
  streaming?: boolean
  statusText?: string
  feedback?: MessageFeedbackState
  feedbackPending?: boolean
}

const EXAMPLE_PROMPTS = [
  'Summarise what is available in our knowledge base.',
  'What are our key internal policies?',
  'Who should I contact for help with IT issues?',
]

export function ChatPage() {
  const { user } = useAuth()
  const toast = useToast()

  const [agent, setAgent] = useState<AgentSummary | null>(null)
  const [agentState, setAgentState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  const [agentError, setAgentError] = useState<string | null>(null)

  const [messages, setMessages] = useState<ChatEntry[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)

  const [sessions, setSessions] = useState<ChatSessionSummary[]>([])
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [sessionsError, setSessionsError] = useState<string | null>(null)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null)
  const [confirmClearAll, setConfirmClearAll] = useState(false)
  const [clearingAll, setClearingAll] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const idCounter = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const messagesAbortRef = useRef<AbortController | null>(null)
  const streamAbortRef = useRef<AbortController | null>(null)

  const abortActiveStream = useCallback(() => {
    if (streamAbortRef.current) {
      streamAbortRef.current.abort()
      streamAbortRef.current = null
    }
  }, [])

  const nextId = () => {
    idCounter.current += 1
    return `message-${idCounter.current}`
  }

  const loadAgent = useCallback(async () => {
    setAgentState('loading')
    setAgentError(null)

    try {
      const summary = await api.agents.me()
      setAgent(summary)
      setAgentState('ready')
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setAgent(null)
        setAgentState('missing')
        return
      }
      if (error instanceof DOMException && error.name === 'AbortError') return
      setAgentState('error')
      setAgentError(describeApiError(error, 'Could not load the company agent.'))
    }
  }, [])

  const loadSessions = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setLoadingSessions(true)
      setSessionsError(null)
    }

    try {
      const list = await api.chat.listSessions()
      setSessions(list)
      setSessionsError(null)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      if (!options?.silent) {
        setSessionsError(describeApiError(error, 'Could not load conversation history.'))
      }
    } finally {
      if (!options?.silent) setLoadingSessions(false)
    }
  }, [])

  useEffect(() => {
    void loadAgent()
    void loadSessions()
  }, [loadAgent, loadSessions])

  useEffect(() => {
    return () => {
      messagesAbortRef.current?.abort()
      streamAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  const startNewChat = () => {
    abortActiveStream()
    messagesAbortRef.current?.abort()
    setSending(false)
    setActiveSessionId(null)
    setMessages([])
    setLoadingMessages(false)
    inputRef.current?.focus()
  }

  const selectSession = async (session: ChatSessionSummary) => {
    if (session.id === activeSessionId && messages.length > 0 && !sending) return

    abortActiveStream()
    messagesAbortRef.current?.abort()
    setSending(false)
    const controller = new AbortController()
    messagesAbortRef.current = controller

    setActiveSessionId(session.id)
    setLoadingMessages(true)
    setMessages([])

    try {
      const history = await api.chat.getSessionMessages(session.id, controller.signal)
      setMessages(
        history.map((item) => {
          const isUser = item.role.toUpperCase() === 'USER'
          const sources = item.sources ?? []
          return {
            id: item.id,
            serverMessageId: isUser ? undefined : item.id,
            role: isUser ? 'user' : 'assistant',
            content: item.content,
            grounded: isUser ? undefined : sources.length > 0,
            sources: isUser ? undefined : sources,
            feedback: isUser ? undefined : (item.feedback ?? null),
            timestamp: item.createdAt,
          }
        }),
      )
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      toast.error('Could not open conversation', describeApiError(error))
      if (error instanceof ApiError && error.status === 404) {
        setActiveSessionId(null)
        void loadSessions({ silent: true })
      }
    } finally {
      if (messagesAbortRef.current === controller) {
        setLoadingMessages(false)
      }
    }
  }

  const handleDeleteSession = async (sessionId: string) => {
    if (deletingSessionId || sending) return
    setDeletingSessionId(sessionId)

    try {
      await api.chat.deleteSession(sessionId)
      setSessions((current) => current.filter((item) => item.id !== sessionId))
      if (activeSessionId === sessionId) {
        setActiveSessionId(null)
        setMessages([])
      }
      toast.success('Conversation deleted')
    } catch (error) {
      toast.error('Delete failed', describeApiError(error))
    } finally {
      setDeletingSessionId(null)
    }
  }

  const handleClearAllSessions = async () => {
    if (clearingAll) return
    setClearingAll(true)

    try {
      await api.chat.clearSessions()
      setSessions([])
      setActiveSessionId(null)
      setMessages([])
      setConfirmClearAll(false)
      toast.success('Chat history cleared')
    } catch (error) {
      toast.error('Could not clear history', describeApiError(error))
    } finally {
      setClearingAll(false)
    }
  }

  const canChat = agentState === 'ready' && agent?.isActive === true && !sending && !loadingMessages

  const handleSend = async () => {
    const text = input.trim()
    if (!text || !canChat) return

    const userMsgId = nextId()
    const assistantMsgId = nextId()
    const previousSessionId = activeSessionId

    setMessages((current) => [
      ...current,
      { id: userMsgId, role: 'user', content: text, timestamp: new Date().toISOString() },
      {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        streaming: true,
        statusText: 'Thinking…',
        agentName: agent?.name,
      },
    ])
    setInput('')
    setSending(true)

    const controller = new AbortController()
    streamAbortRef.current = controller

    try {
      await api.chat.stream(text, previousSessionId, {
        signal: controller.signal,
        onStatus: (statusMessage) => {
          setMessages((current) =>
            current.map((item) =>
              item.id === assistantMsgId
                ? { ...item, statusText: statusMessage }
                : item,
            ),
          )
        },
        onToken: (delta) => {
          setMessages((current) =>
            current.map((item) =>
              item.id === assistantMsgId
                ? {
                    ...item,
                    statusText: undefined,
                    content: item.content + delta,
                  }
                : item,
            ),
          )
        },
        onDone: (payload) => {
          if (payload.sessionId) {
            setActiveSessionId(payload.sessionId)
          }
          setMessages((current) =>
            current.map((item) =>
              item.id === assistantMsgId
                ? {
                    ...item,
                    serverMessageId: payload.messageId ?? item.serverMessageId,
                    streaming: false,
                    statusText: undefined,
                    grounded: Boolean(payload.usedRag),
                    sources: payload.sources ?? [],
                    agentName: payload.agentName ?? item.agentName,
                    modelUsed: payload.modelName,
                    feedback: null,
                    timestamp: payload.timestamp ?? new Date().toISOString(),
                  }
                : item,
            ),
          )
          void loadSessions({ silent: true })
        },
        onError: (errMsg) => {
          setMessages((current) =>
            current.map((item) =>
              item.id === assistantMsgId
                ? {
                    ...item,
                    streaming: false,
                    statusText: undefined,
                    failed: true,
                    content: item.content || errMsg,
                    timestamp: new Date().toISOString(),
                  }
                : item,
            ),
          )
          toast.error('Message failed', errMsg)
        },
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setMessages((current) =>
          current
            .map((item) =>
              item.id === assistantMsgId
                ? { ...item, streaming: false, statusText: undefined }
                : item,
            )
            .filter((item) => !(item.id === assistantMsgId && item.content.length === 0)),
        )
        return
      }

      const message = describeApiError(error, 'The agent could not answer that question.')
      if (error instanceof ApiError && error.status === 404 && activeSessionId) {
        setActiveSessionId(null)
        void loadSessions({ silent: true })
      }
      setMessages((current) =>
        current.map((item) =>
          item.id === assistantMsgId
            ? {
                ...item,
                streaming: false,
                statusText: undefined,
                failed: true,
                content: message,
                timestamp: new Date().toISOString(),
              }
            : item,
        ),
      )
      toast.error('Message failed', message)
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null
      }
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const submitMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleSend()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void handleSend()
    }
  }

  const applyExamplePrompt = (prompt: string) => {
    setInput(prompt)
    inputRef.current?.focus()
  }

  const handleFeedback = async (entry: ChatEntry, vote: 'UP' | 'DOWN') => {
    if (!entry.serverMessageId || entry.feedbackPending) return
    const previous: MessageFeedbackState = entry.feedback ?? null
    const nextValue: MessageFeedbackValue = previous === vote ? 'NONE' : vote
    const optimistic: MessageFeedbackState = nextValue === 'NONE' ? null : nextValue

    setMessages((current) =>
      current.map((item) =>
        item.id === entry.id
          ? { ...item, feedback: optimistic, feedbackPending: true }
          : item,
      ),
    )

    try {
      const response = await api.chat.submitFeedback(entry.serverMessageId, {
        feedback: nextValue,
      })
      setMessages((current) =>
        current.map((item) =>
          item.id === entry.id
            ? { ...item, feedback: response.feedback, feedbackPending: false }
            : item,
        ),
      )
    } catch (error) {
      setMessages((current) =>
        current.map((item) =>
          item.id === entry.id
            ? { ...item, feedback: previous, feedbackPending: false }
            : item,
        ),
      )
      toast.error('Feedback failed', describeApiError(error))
    }
  }

  const placeholder =
    agentState !== 'ready'
      ? 'Agent unavailable'
      : !agent?.isActive
        ? 'Agent is inactive'
        : sending
          ? 'Wait for the current answer…'
          : 'Ask a question about your company documents…'

  return (
    <div className="surface-card flex h-[calc(100dvh-7rem)] min-h-[32rem] overflow-hidden rounded-2xl">
      {sidebarOpen ? (
        <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-surface-muted/45 sm:w-72">
          <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-3">
            <Button
              variant="secondary"
              size="sm"
              className="flex-1 justify-start"
              onClick={startNewChat}
              disabled={sending}
              icon={<MessageSquarePlus className="h-4 w-4 text-accent" aria-hidden="true" />}
            >
              New chat
            </Button>
            {sessions.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmClearAll(true)}
                disabled={sending || clearingAll}
                className="px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                title="Clear all chat history"
                aria-label="Clear all chat history"
                icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
              >
                <span className="sr-only">Clear all</span>
              </Button>
            ) : null}
          </div>

          <div className="scrollbar-slim min-h-0 flex-1 overflow-y-auto p-2">
            {loadingSessions ? (
              <div className="flex items-center justify-center py-8 text-xs text-ink-muted">
                <Spinner className="mr-2 h-3.5 w-3.5 text-accent" /> Loading history…
              </div>
            ) : sessionsError ? (
              <div className="p-2">
                <ErrorNotice message={sessionsError} onRetry={() => void loadSessions()} />
              </div>
            ) : sessions.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs leading-relaxed text-ink-muted">
                No saved conversations yet. Start a chat to save multi-turn history.
              </p>
            ) : (
              <ul className="space-y-1">
                {sessions.map((session) => {
                  const isActive = session.id === activeSessionId
                  const isDeleting = deletingSessionId === session.id

                  return (
                    <li key={session.id} className="group relative flex items-center">
                      <button
                        type="button"
                        onClick={() => void selectSession(session)}
                        disabled={sending || isDeleting}
                        className={`pressable flex min-w-0 flex-1 flex-col rounded-xl px-3 py-2 pr-8 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                          isActive
                            ? 'bg-accent-soft text-accent-ink ring-1 ring-inset ring-accent-border'
                            : 'text-ink-secondary hover:bg-surface hover:text-ink'
                        }`}
                      >
                        <span className="truncate text-[13px] font-medium" title={session.title}>
                          {session.title}
                        </span>
                        <span className="mt-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
                          {formatTimeAgo(session.updatedAt)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(session.id)}
                        disabled={isDeleting || sending}
                        aria-label={`Delete conversation ${session.title}`}
                        title="Delete conversation"
                        className="pressable absolute right-1.5 rounded-lg p-1.5 text-ink-muted opacity-75 hover:bg-rose-50 hover:text-rose-600 focus:opacity-100 disabled:opacity-40 lg:opacity-0 lg:group-hover:opacity-100"
                      >
                        {isDeleting ? (
                          <Spinner className="h-3.5 w-3.5" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
          <Button
            variant="ghost"
            size="sm"
            className="px-2"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? 'Hide conversation history' : 'Show conversation history'}
            title={sidebarOpen ? 'Hide history' : 'Show history'}
            icon={<PanelLeft className="h-4 w-4" aria-hidden="true" />}
          >
            <span className="sr-only">Toggle history</span>
          </Button>

          <BrandMark size="sm" />

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">
              {agentState === 'ready' && agent ? agent.name : 'Company Agent'}
            </p>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-secondary">
              {agentState === 'ready' && agent ? (
                <>
                  <span
                    className={`inline-flex h-1.5 w-1.5 shrink-0 rounded-full ${
                      agent.isActive ? 'bg-emerald-500' : 'bg-[#94A3B8]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{agent.isActive ? 'Active' : 'Inactive'}</span>
                  <span className="text-line-strong" aria-hidden="true">·</span>
                </>
              ) : null}
              <span className="truncate">Grounded in your company documents</span>
            </div>
          </div>

          {messages.length > 0 ? (
            <Badge tone="info">
              <span className="tabular-nums">
                {pluralize(messages.filter((message) => message.role === 'user').length, 'question')}
              </span>
            </Badge>
          ) : null}

          <Button
            variant="secondary"
            size="sm"
            onClick={startNewChat}
            disabled={sending || (messages.length === 0 && !activeSessionId)}
            icon={<MessageSquarePlus className="h-4 w-4" aria-hidden="true" />}
          >
            New chat
          </Button>
        </header>

        {agentState === 'ready' && agent && !agent.isActive ? (
          <div
            role="status"
            className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs leading-relaxed text-amber-800 sm:px-5"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              This agent is currently inactive. A company administrator must enable it in Agent
              Settings before the workspace can chat.
            </span>
          </div>
        ) : null}

        <div className="scrollbar-slim min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {agentState === 'loading' ? <InlineLoader label="Loading agent…" /> : null}

          {loadingMessages ? <InlineLoader label="Loading conversation…" /> : null}

          {agentState === 'missing' ? (
            <EmptyState
              icon={<Bot className="h-6 w-6" aria-hidden="true" />}
              title="No agent configured"
              description="This company does not have an AI agent yet. A company administrator can create or restore one from Agent Settings."
              action={
                <Button variant="secondary" size="sm" onClick={() => void loadAgent()} icon={<RefreshCw className="h-4 w-4" />}>
                  Check again
                </Button>
              }
            />
          ) : null}

          {agentState === 'error' ? (
            <div className="mx-auto max-w-xl py-10">
              <ErrorNotice message={agentError ?? 'Could not load the company agent.'} onRetry={() => void loadAgent()} />
            </div>
          ) : null}

          {agentState === 'ready' && !loadingMessages && messages.length === 0 ? (
          <div className="mx-auto flex max-w-xl flex-col items-center py-8 text-center">
            <BrandMark size="lg" />
            <h2 className="mt-5 text-xl font-bold tracking-[-0.02em] text-ink">
              Hi {user?.name.split(' ')[0] ?? 'there'}, ask {agent?.name ?? 'your agent'} anything
            </h2>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-secondary">
              Answers are generated from documents your company has indexed and connected MCP
              tools, with citations for every source used.
            </p>

            <div className="mt-6 grid w-full gap-2.5">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => applyExamplePrompt(prompt)}
                  disabled={!agent?.isActive}
                  className="pressable rounded-xl border border-line bg-surface px-4 py-3 text-left text-sm text-ink-secondary shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-accent-border hover:bg-accent-soft/50 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.length > 0 ? (
          <div className="space-y-5">
            {messages.map((message) =>
              message.role === 'user' ? (
                <div key={message.id} className="flex justify-end gap-3">
                  <div className="max-w-[min(85%,44rem)] rounded-2xl rounded-br-md bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] px-4 py-2.5 text-sm leading-relaxed text-white shadow-[0_2px_10px_-2px_rgba(37,99,235,0.38)]">
                    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.content}</p>
                  </div>
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted font-mono text-[11px] font-semibold text-ink-secondary ring-1 ring-inset ring-line">
                    {initials(user?.name ?? 'You')}
                  </span>
                </div>
              ) : (
                <div key={message.id} className="flex justify-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#EFF6FF] to-[#F0FDFA] text-accent ring-1 ring-inset ring-accent-border/70">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 max-w-[min(88%,46rem)] flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink">
                        {message.agentName ?? agent?.name ?? 'Agent'}
                      </span>
                      {message.grounded !== undefined ? (
                        <GroundedBadge grounded={message.grounded} />
                      ) : null}
                      {message.modelUsed ? (
                        <span className="font-mono text-[11px] text-ink-muted">{message.modelUsed}</span>
                      ) : null}
                      {message.timestamp ? (
                        <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                          {formatTimeAgo(message.timestamp)}
                        </span>
                      ) : null}
                    </div>

                    {message.failed ? (
                      <div className="flex items-start gap-2 rounded-2xl rounded-tl-md border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm leading-relaxed text-[#9F1239]">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <p className="min-w-0 [overflow-wrap:anywhere]">{message.content}</p>
                      </div>
                    ) : (
                      <div className="rounded-2xl rounded-tl-md border border-line bg-surface px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                        {message.streaming && message.statusText ? (
                          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-teal-border bg-teal-soft px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#0F766E]">
                            <Spinner className="h-3 w-3 text-[#0D9488]" />
                            <span>{message.statusText}</span>
                          </div>
                        ) : null}

                        {message.content ? (
                          <div className={`markdown-body ${message.streaming ? 'streaming-caret' : ''}`}>
                            <ReactMarkdown>{message.content}</ReactMarkdown>
                          </div>
                        ) : message.streaming && !message.statusText ? (
                          <div className="flex items-center gap-1.5 py-1">
                            <span className="sr-only">The agent is writing a reply</span>
                            {[0, 160, 320].map((delay) => (
                              <span
                                key={delay}
                                className="typing-dot h-1.5 w-1.5 rounded-full bg-accent/70"
                                style={{ animationDelay: `${delay}ms` }}
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                        ) : null}

                        <SourceCitations sources={message.sources ?? []} />

                        {!message.streaming && message.serverMessageId ? (
                          <div className="mt-2.5 flex items-center gap-1.5 border-t border-line pt-2">
                            <button
                              type="button"
                              onClick={() => void handleFeedback(message, 'UP')}
                              disabled={message.feedbackPending}
                              aria-label="Thumbs up"
                              title="Helpful"
                              aria-pressed={message.feedback === 'UP'}
                              className={`pressable inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium disabled:opacity-60 ${
                                message.feedback === 'UP'
                                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                                  : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
                              }`}
                            >
                              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleFeedback(message, 'DOWN')}
                              disabled={message.feedbackPending}
                              aria-label="Thumbs down"
                              title="Not helpful"
                              aria-pressed={message.feedback === 'DOWN'}
                              className={`pressable inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium disabled:opacity-60 ${
                                message.feedback === 'DOWN'
                                  ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C]'
                                  : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
                              }`}
                            >
                              <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}

            <div ref={bottomRef} />
          </div>
        ) : null}
      </div>

      <div className="border-t border-line bg-surface px-4 py-3 sm:px-5">
        <form onSubmit={submitMessage} className="flex items-end gap-2">
          <div className="flex flex-1 items-end rounded-xl border border-line bg-surface-muted/50 px-3 py-1.5 transition-[border-color,box-shadow,background-color] duration-150 focus-within:border-accent focus-within:bg-surface focus-within:ring-3 focus-within:ring-accent/15">
            <label htmlFor="chat-input" className="sr-only">
              Message the agent
            </label>
            <textarea
              id="chat-input"
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              disabled={!canChat}
              placeholder={placeholder}
              className="max-h-40 min-h-[1.75rem] w-full resize-none bg-transparent py-1 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none disabled:cursor-not-allowed"
            />
          </div>

          {sending ? (
            <Button
              type="button"
              variant="secondary"
              onClick={abortActiveStream}
              className="h-10 rounded-xl px-3.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              aria-label="Stop streaming"
              icon={<Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
            >
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={!canChat || input.trim().length === 0}
              className="h-10 w-10 rounded-xl px-0"
              aria-label="Send message"
              icon={<Send className="h-4 w-4" aria-hidden="true" />}
            >
              <span className="sr-only">Send</span>
            </Button>
          )}
        </form>

        <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-muted">
          {sending ? (
            <>
              <Spinner className="h-3 w-3" /> Retrieving chunks and generating an answer…
            </>
          ) : (
            'Answers are limited to your company documents. Enter to send, Shift + Enter for a new line.'
          )}
        </p>
      </div>
      </div>

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear all chat history?"
        description="This permanently deletes all of your saved conversations and messages in this workspace. This cannot be undone."
        confirmLabel="Clear all history"
        loading={clearingAll}
        onConfirm={() => void handleClearAllSessions()}
        onCancel={() => {
          if (!clearingAll) setConfirmClearAll(false)
        }}
      />
    </div>
  )
}

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import {
  AlertTriangle,
  Bot,
  MessageSquarePlus,
  PanelLeft,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, ApiError, describeApiError } from '../lib/api'
import { formatTimeAgo, initials } from '../lib/format'
import { Button } from '../components/Button'
import { Badge, GroundedBadge } from '../components/Badge'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice } from '../components/FormField'
import { InlineLoader, Spinner } from '../components/Spinner'
import { SourceCitations } from '../components/SourceCitations'
import type { AgentSummary, ChatSessionSummary, SourceCitation } from '../types'

interface ChatEntry {
  id: string
  role: 'user' | 'assistant'
  content: string
  grounded?: boolean
  sources?: SourceCitation[]
  agentName?: string
  modelUsed?: string
  timestamp?: string
  failed?: boolean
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
    }
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  const startNewChat = () => {
    if (sending) return
    messagesAbortRef.current?.abort()
    setActiveSessionId(null)
    setMessages([])
    setLoadingMessages(false)
    inputRef.current?.focus()
  }

  const selectSession = async (session: ChatSessionSummary) => {
    if (sending) return
    if (session.id === activeSessionId && messages.length > 0) return

    messagesAbortRef.current?.abort()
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
            role: isUser ? 'user' : 'assistant',
            content: item.content,
            grounded: isUser ? undefined : sources.length > 0,
            sources: isUser ? undefined : sources,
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

    setMessages((current) => [
      ...current,
      { id: nextId(), role: 'user', content: text, timestamp: new Date().toISOString() },
    ])
    setInput('')
    setSending(true)

    try {
      const response = await api.chat.send(text, activeSessionId)
      if (response.sessionId) {
        setActiveSessionId(response.sessionId)
      }

      setMessages((current) => [
        ...current,
        {
          id: nextId(),
          role: 'assistant',
          content: response.reply,
          grounded: response.grounded,
          sources: response.sources ?? [],
          agentName: response.agentName,
          modelUsed: response.modelUsed,
          timestamp: response.timestamp,
        },
      ])

      void loadSessions({ silent: true })
    } catch (error) {
      const message = describeApiError(error, 'The agent could not answer that question.')
      if (error instanceof ApiError && error.status === 404 && activeSessionId) {
        setActiveSessionId(null)
        void loadSessions({ silent: true })
      }
      setMessages((current) => [
        ...current,
        {
          id: nextId(),
          role: 'assistant',
          content: message,
          failed: true,
          timestamp: new Date().toISOString(),
        },
      ])
      toast.error('Message failed', message)
    } finally {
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

  const placeholder =
    agentState !== 'ready'
      ? 'Agent unavailable'
      : !agent?.isActive
        ? 'Agent is inactive'
        : sending
          ? 'Wait for the current answer…'
          : 'Ask a question about your company documents…'

  return (
    <div className="reveal flex h-[calc(100dvh-7rem)] min-h-[32rem] overflow-hidden rounded-xl border border-hairline bg-paper">
      {sidebarOpen ? (
        <aside className="flex w-56 shrink-0 flex-col border-r border-hairline bg-stone sm:w-72">
          <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-3">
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
                className="text-crimson hover:bg-crimson-tint hover:text-crimson"
                title="Clear all chat history"
                aria-label="Clear all chat history"
                icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
              >
                <span className="sr-only">Clear all</span>
              </Button>
            ) : null}
          </div>

          <div className="scrollbar-slim min-h-0 flex-1 overflow-y-auto py-2">
            {loadingSessions ? (
              <div className="flex items-center justify-center py-8 text-xs text-ink-faint">
                <Spinner className="mr-2 h-3.5 w-3.5" /> Loading history…
              </div>
            ) : sessionsError ? (
              <div className="p-2">
                <ErrorNotice message={sessionsError} onRetry={() => void loadSessions()} />
              </div>
            ) : sessions.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs leading-relaxed text-ink-faint">
                No saved conversations yet. Start a chat to save multi-turn history.
              </p>
            ) : (
              <ul>
                {sessions.map((session) => {
                  const isActive = session.id === activeSessionId
                  const isDeleting = deletingSessionId === session.id

                  return (
                    <li key={session.id} className="group relative flex items-center">
                      <button
                        type="button"
                        onClick={() => void selectSession(session)}
                        disabled={sending || isDeleting}
                        className={`flex min-w-0 flex-1 flex-col border-l-2 py-2 pl-3 pr-8 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                          isActive
                            ? 'border-accent bg-paper text-ink'
                            : 'border-transparent text-ink-soft hover:bg-paper/70 hover:text-ink'
                        }`}
                      >
                        <span className="truncate text-xs font-medium" title={session.title}>
                          {session.title}
                        </span>
                        <span className="mt-0.5 text-[11px] tabular-nums text-ink-faint">
                          {formatTimeAgo(session.updatedAt)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteSession(session.id)}
                        disabled={isDeleting || sending}
                        aria-label={`Delete conversation ${session.title}`}
                        title="Delete conversation"
                        className="absolute right-1.5 rounded-md p-1.5 text-ink-faint opacity-0 transition-colors duration-150 hover:bg-crimson-tint hover:text-crimson focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group-hover:opacity-100 disabled:opacity-40"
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
        <header className="flex flex-wrap items-center gap-3 border-b border-hairline px-4 py-3 sm:px-5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? 'Hide conversation history' : 'Show conversation history'}
            title={sidebarOpen ? 'Hide history' : 'Show history'}
            icon={<PanelLeft className="h-4 w-4" aria-hidden="true" />}
          >
            <span className="sr-only">Toggle history</span>
          </Button>

          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline bg-stone text-accent">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base font-medium leading-snug tracking-[-0.02em] text-ink">
              {agentState === 'ready' && agent ? agent.name : 'Company Agent'}
            </p>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-soft">
              {agentState === 'ready' && agent ? (
                <>
                  <span
                    className={`inline-flex h-1.5 w-1.5 rounded-full ${
                      agent.isActive ? 'bg-sage' : 'bg-ink-faint'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{agent.isActive ? 'Active' : 'Inactive'}</span>
                  <span className="text-hairline" aria-hidden="true">
                    /
                  </span>
                </>
              ) : null}
              <span className="truncate">Grounded in your company documents</span>
            </div>
          </div>

          {messages.length > 0 ? (
            <Badge tone="neutral">
              {messages.filter((message) => message.role === 'user').length} questions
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
            className="flex items-start gap-2 border-b border-ochre/20 bg-ochre-tint px-4 py-2.5 text-xs leading-relaxed text-ochre sm:px-5"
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
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadAgent()}
                  icon={<RefreshCw className="h-4 w-4" />}
                >
                  Check again
                </Button>
              }
            />
          ) : null}

          {agentState === 'error' ? (
            <div className="mx-auto max-w-xl py-10">
              <ErrorNotice
                message={agentError ?? 'Could not load the company agent.'}
                onRetry={() => void loadAgent()}
              />
            </div>
          ) : null}

          {agentState === 'ready' && !loadingMessages && messages.length === 0 ? (
            <div className="mx-auto max-w-2xl py-6 sm:py-10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
                New conversation
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-3xl">
                Hi {user?.name.split(' ')[0] ?? 'there'}, ask {agent?.name ?? 'your agent'} anything.
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-soft">
                Answers are generated only from documents your company has uploaded, with citations
                for every source used.
              </p>

              <div className="mt-7 border-t border-hairline">
                {EXAMPLE_PROMPTS.map((prompt, index) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => applyExamplePrompt(prompt)}
                    disabled={!agent?.isActive}
                    className="group flex w-full items-baseline gap-4 border-b border-hairline px-1 py-3.5 text-left text-sm text-ink-soft transition-colors duration-150 hover:bg-stone/60 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="font-mono text-[11px] tabular-nums text-ink-faint group-hover:text-accent">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {messages.length > 0 ? (
            <div className="space-y-6">
              {messages.map((message) =>
                message.role === 'user' ? (
                  <div key={message.id} className="flex justify-end gap-3">
                    <div className="max-w-[min(85%,44rem)] rounded-lg border border-hairline bg-stone px-4 py-2.5 text-sm leading-relaxed text-ink">
                      <p className="whitespace-pre-wrap break-words">{message.content}</p>
                    </div>
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper font-mono text-[10px] font-semibold text-ink-soft">
                      {initials(user?.name ?? 'You')}
                    </span>
                  </div>
                ) : (
                  <div key={message.id} className="flex justify-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-stone text-accent">
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </span>

                    <div className="min-w-0 max-w-[min(88%,46rem)] flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-hairline pb-2">
                        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink">
                          {message.agentName ?? agent?.name ?? 'Agent'}
                        </span>
                        {message.grounded !== undefined ? (
                          <GroundedBadge grounded={message.grounded} />
                        ) : null}
                        {message.modelUsed ? (
                          <span className="font-mono text-[11px] text-ink-faint">
                            {message.modelUsed}
                          </span>
                        ) : null}
                        {message.timestamp ? (
                          <span className="ml-auto text-[11px] tabular-nums text-ink-faint">
                            {formatTimeAgo(message.timestamp)}
                          </span>
                        ) : null}
                      </div>

                      {message.failed ? (
                        <div className="flex items-start gap-2 rounded-lg border border-crimson/20 bg-crimson-tint px-4 py-3 text-sm leading-relaxed text-crimson">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                          <p>{message.content}</p>
                        </div>
                      ) : (
                        <div className="px-0.5 py-0.5">
                          <div className="markdown-body">
                            <ReactMarkdown>{message.content}</ReactMarkdown>
                          </div>
                          <SourceCitations sources={message.sources ?? []} />
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )}

              {sending ? (
                <div className="flex justify-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-stone text-accent">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="flex items-center gap-1.5 py-3">
                    <span className="sr-only">The agent is writing a reply</span>
                    {[0, 150, 300].map((delay) => (
                      <span
                        key={delay}
                        className="motion-bounce h-1.5 w-1.5 animate-bounce rounded-full bg-ink-faint"
                        style={{ animationDelay: `${delay}ms` }}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              <div ref={bottomRef} />
            </div>
          ) : null}
        </div>

        <div className="border-t border-hairline bg-paper px-4 py-3 sm:px-5">
          <form onSubmit={submitMessage} className="flex items-end gap-2">
            <div className="flex flex-1 items-end rounded-lg border border-hairline bg-paper px-3 py-2 transition-colors duration-150 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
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
                className="max-h-40 min-h-[1.75rem] w-full resize-none bg-transparent py-1 text-sm leading-relaxed text-ink placeholder:text-ink-faint focus:outline-none disabled:cursor-not-allowed"
              />
            </div>

            <Button
              type="submit"
              loading={sending}
              disabled={!canChat || input.trim().length === 0}
              className="h-10 w-10 shrink-0 px-0"
              aria-label="Send message"
              icon={<Send className="h-4 w-4" aria-hidden="true" />}
            >
              {sending ? null : <span className="sr-only">Send</span>}
            </Button>
          </form>

          <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-faint">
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

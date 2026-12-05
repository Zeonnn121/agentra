import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import { AlertTriangle, Bot, RefreshCw, Send, Sparkles } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { api, ApiError, describeApiError } from '../lib/api'
import { formatTimeAgo, initials } from '../lib/format'
import { Button } from '../components/Button'
import { Badge, GroundedBadge } from '../components/Badge'
import { EmptyState } from '../components/EmptyState'
import { ErrorNotice } from '../components/FormField'
import { InlineLoader, Spinner } from '../components/Spinner'
import { SourceCitations } from '../components/SourceCitations'
import type { AgentSummary, SourceCitation } from '../types'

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

  const idCounter = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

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

  useEffect(() => {
    void loadAgent()
  }, [loadAgent])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  const canChat = agentState === 'ready' && agent?.isActive === true && !sending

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
      const response = await api.chat.send(text)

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
    } catch (error) {
      const message = describeApiError(error, 'The agent could not answer that question.')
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
    <div className="flex h-[calc(100dvh-7rem)] min-h-[32rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
          <Bot className="h-5 w-5" aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">
            {agentState === 'ready' && agent ? agent.name : 'Company Agent'}
          </p>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
            {agentState === 'ready' && agent ? (
              <>
                <span
                  className={`inline-flex h-1.5 w-1.5 rounded-full ${
                    agent.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>{agent.isActive ? 'Active' : 'Inactive'}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
              </>
            ) : null}
            <span>Grounded in your company documents</span>
          </div>
        </div>

        {messages.length > 0 ? (
          <Badge tone="neutral">{messages.filter((message) => message.role === 'user').length} questions</Badge>
        ) : null}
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

        {agentState === 'ready' && messages.length === 0 ? (
          <div className="mx-auto flex max-w-xl flex-col items-center py-8 text-center">
            <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="text-base font-semibold text-slate-900">
              Hi {user?.name.split(' ')[0] ?? 'there'}, ask {agent?.name ?? 'your agent'} anything
            </h2>
            <p className="mt-1 max-w-md text-sm leading-relaxed text-slate-500">
              Answers are generated only from documents your company has uploaded, with citations
              for every source used.
            </p>

            <div className="mt-6 grid w-full gap-2">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => applyExamplePrompt(prompt)}
                  disabled={!agent?.isActive}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-600 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50/40 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-50"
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
                  <div className="max-w-[min(85%,44rem)] rounded-2xl rounded-br-md bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm">
                    <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  </div>
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-600">
                    {initials(user?.name ?? 'You')}
                  </span>
                </div>
              ) : (
                <div key={message.id} className="flex justify-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 max-w-[min(88%,46rem)] flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-slate-500">
                        {message.agentName ?? agent?.name ?? 'Agent'}
                      </span>
                      {message.grounded !== undefined ? (
                        <GroundedBadge grounded={message.grounded} />
                      ) : null}
                      {message.modelUsed ? (
                        <span className="font-mono text-[11px] text-slate-400">{message.modelUsed}</span>
                      ) : null}
                      {message.timestamp ? (
                        <span className="text-[11px] text-slate-400">{formatTimeAgo(message.timestamp)}</span>
                      ) : null}
                    </div>

                    {message.failed ? (
                      <div className="flex items-start gap-2 rounded-2xl rounded-tl-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-relaxed text-rose-700">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <p>{message.content}</p>
                      </div>
                    ) : (
                      <div className="rounded-2xl rounded-tl-md border border-slate-200 bg-white px-4 py-3 shadow-sm">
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
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
                  <span className="sr-only">The agent is writing a reply</span>
                  {[0, 150, 300].map((delay) => (
                    <span
                      key={delay}
                      className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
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

      <div className="border-t border-slate-100 bg-white px-4 py-3 sm:px-5">
        <form onSubmit={submitMessage} className="flex items-end gap-2">
          <div className="flex flex-1 items-end rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-indigo-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-indigo-500/10">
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
              className="max-h-40 min-h-[1.75rem] w-full resize-none bg-transparent py-1 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
            />
          </div>

          <Button
            type="submit"
            loading={sending}
            disabled={!canChat || input.trim().length === 0}
            className="h-11 w-11 rounded-2xl px-0"
            aria-label="Send message"
            icon={<Send className="h-4 w-4" aria-hidden="true" />}
          >
            {sending ? null : <span className="sr-only">Send</span>}
          </Button>
        </form>

        <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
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
  )
}

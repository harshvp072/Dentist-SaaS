import * as React from 'react'
import { Bot, Send, X } from 'lucide-react'
import { ChatMessage } from './ChatMessage'
import { BookingConfirmationCard, type BookingConfirmation } from './BookingConfirmationCard'
import { HumanTakeoverBanner } from './HumanTakeoverBanner'
import { useConversationPolling, type UIMessage } from './useConversationPolling'
import { cn } from '@/lib/utils'

export interface ClinicChatWidgetProps {
  clinicSlug: string
  assistantName: string
  welcomeMessage: string | null
  emergencyPhone: string | null
}

interface SendResponse {
  reply?: string
  conversation_id?: string
  status?: string
  booking_confirmation?: BookingConfirmation
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function sessionStorageKey(clinicSlug: string): string {
  return `dentflow_chat_${clinicSlug}`
}

function getOrCreateSessionId(clinicSlug: string): string {
  const key = sessionStorageKey(clinicSlug)
  try {
    const existing = window.localStorage.getItem(key)
    if (existing) return existing
  } catch {
    // localStorage unavailable; fall through to a fresh id.
  }
  const id = crypto.randomUUID()
  try {
    window.localStorage.setItem(key, id)
  } catch {
    // Best effort only.
  }
  return id
}

export type { UIMessage }

function ClinicChatWidget({
  clinicSlug,
  assistantName,
  welcomeMessage,
  emergencyPhone,
}: ClinicChatWidgetProps) {
  // 11.1 — props with defaults
  const effectiveAssistantName = assistantName.trim() || 'DentFlow Assistant'
  const effectiveWelcome =
    welcomeMessage ??
    `Hi! I'm ${effectiveAssistantName}. How can I help you today?`

  const [open, setOpen] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const [input, setInput] = React.useState('')
  const [status, setStatus] = React.useState<string>('ai')
  const [conversationId, setConversationId] = React.useState<string | null>(null)
  const [retrying, setRetrying] = React.useState(false)

  const [sessionId] = React.useState<string>(() => getOrCreateSessionId(clinicSlug))

  const [messages, setMessages] = React.useState<UIMessage[]>(() => [
    {
      id: newId('seed'),
      role: 'assistant',
      content: effectiveWelcome,
      createdAt: new Date().toISOString(),
    },
  ])

  const lastUserMessageRef = React.useRef<string | null>(null)
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null)

  // 11.6 — poll while staff has taken over and the panel is open
  useConversationPolling(clinicSlug, sessionId, open && status === 'human_takeover', (incoming, nextStatus) => {
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id))
      const fresh = incoming.filter((m) => !seen.has(m.id))
      return fresh.length > 0 ? [...prev, ...fresh] : prev
    })
    setStatus(nextStatus)
  })

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending, status])

  const sendMessage = React.useCallback(
    async (text: string, opts?: { suppressUserBubble?: boolean }) => {
      const trimmed = text.trim()
      if (!trimmed || sending) return

      lastUserMessageRef.current = trimmed
      setInput('')
      setMessages((prev) => {
        const base = prev.filter((m) => !m.retry)
        return [
          ...base,
          ...(opts?.suppressUserBubble
            ? []
            : [
                {
                  id: newId('local'),
                  role: 'user' as const,
                  content: trimmed,
                  createdAt: new Date().toISOString(),
                  optimistic: true,
                },
              ]),
        ]
      })
      setSending(true)

      try {
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-receptionist`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clinic_slug: clinicSlug,
              session_id: sessionId,
              message: trimmed,
              channel: 'web_widget',
            }),
          }
        )

        if (res.status === 429) {
          // 11.7 — monthly quota exhausted
          setMessages((prev) => [
            ...prev,
            {
              id: newId('err'),
              role: 'assistant',
              content: emergencyPhone
                ? `Our assistant is taking a break this month. Please call ${emergencyPhone} to book.`
                : 'Our assistant is taking a break this month. Please call the clinic to book.',
              createdAt: new Date().toISOString(),
            },
          ])
          return
        }

        if (!res.ok) {
          throw new Error(`Request failed with status ${res.status}`)
        }

        const data = (await res.json()) as SendResponse
        if (data.conversation_id) setConversationId(data.conversation_id)
        if (data.status) setStatus(data.status)

        // Keep the user bubble, clear its optimistic flag, append the reply.
        setMessages((prev) => [
          ...prev.map((m) => (m.optimistic ? { ...m, optimistic: false } : m)),
          {
            id: newId('reply'),
            role: data.status === 'human_takeover' ? 'staff' : 'assistant',
            content: data.reply ?? 'Sorry, I did not catch that. Could you rephrase?',
            createdAt: new Date().toISOString(),
            booking_confirmation: data.booking_confirmation,
          },
        ])
      } catch {
        // 11.7 — error path with retry
        const base = emergencyPhone
          ? `Something went wrong. Please call us at ${emergencyPhone}.`
          : 'Something went wrong. Please try again.'
        setMessages((prev) => [
          ...prev.map((m) => (m.optimistic ? { ...m, optimistic: false } : m)),
          {
            id: newId('err'),
            role: 'assistant',
            content: base,
            createdAt: new Date().toISOString(),
            retry: true,
          },
        ])
      } finally {
        setSending(false)
      }
    },
    [clinicSlug, sessionId, sending, emergencyPhone]
  )

  const handleRetry = async () => {
    const last = lastUserMessageRef.current
    if (!last || retrying) return
    setRetrying(true)
    try {
      await sendMessage(last, { suppressUserBubble: true })
    } finally {
      setRetrying(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void sendMessage(input)
  }

  const removeRetryMessages = () => {
    setMessages((prev) => prev.filter((m) => !m.retry))
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value)
    if (e.target.value && messages.some((m) => m.retry)) {
      removeRetryMessages()
    }
  }

  const takeover = status === 'human_takeover'

  return (
    <>
      {/* 11.2 — floating bubble */}
      <button
        type="button"
        aria-label={open ? 'Close chat' : 'Open chat'}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-teal-600 text-white shadow-lg transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-teal-400'
        )}
      >
        {open ? <X className="h-6 w-6" /> : <Bot className="h-6 w-6" />}
      </button>

      {/* 11.8 — responsive panel: bottom sheet under sm */}
      {open && (
        <div
          role="dialog"
          aria-label={`${effectiveAssistantName} chat`}
          className={cn(
            'fixed z-50 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl',
            // Desktop
            'bottom-24 right-5 h-[520px] w-[380px] max-w-[calc(100vw-2.5rem)]',
            // Mobile: full-height bottom sheet
            'max-sm:inset-x-2 max-sm:bottom-2 max-sm:top-16 max-sm:h-auto max-sm:w-auto max-sm:max-h-[85vh]',
            'max-sm:pb-[env(safe-area-inset-bottom)]'
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-100 text-teal-700">
                <Bot className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">{effectiveAssistantName}</p>
                <span className="inline-block rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-500">
                  AI
                </span>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close chat"
              onClick={() => setOpen(false)}
              className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
            {messages.map((m) => (
              <div key={m.id}>
                <ChatMessage
                  role={m.role}
                  content={m.content}
                  createdAt={m.createdAt}
                >
                  {m.booking_confirmation ? (
                    <BookingConfirmationCard confirmation={m.booking_confirmation} />
                  ) : m.retry ? (
                    <button
                      type="button"
                      onClick={handleRetry}
                      disabled={retrying}
                      className="mt-2 rounded-full border border-teal-300 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700 transition-colors hover:bg-teal-100 disabled:opacity-50"
                    >
                      {retrying ? 'Retrying…' : 'Retry'}
                    </button>
                  ) : null}
                </ChatMessage>
                {m.optimistic && (
                  <p className="mt-0.5 text-right text-[10px] text-slate-400">Sending…</p>
                )}
              </div>
            ))}

            {/* 11.4 — typing indicator */}
            {sending && (
              <div className="flex justify-end">
                <div className="flex items-center gap-1 rounded-2xl rounded-tr-sm bg-teal-600 px-4 py-3">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-white/80" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-white/80 [animation-delay:120ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-white/80 [animation-delay:240ms]" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 11.5 — takeover banner (input stays enabled) */}
          {takeover && (
            <div className="px-4 pb-2">
              <HumanTakeoverBanner />
            </div>
          )}

          {/* Input row */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-slate-100 px-4 py-3">
            <input
              type="text"
              value={input}
              onChange={handleInputChange}
              placeholder={takeover ? 'Message the clinic team…' : 'Type your message…'}
              className="h-10 flex-1 rounded-full border border-slate-200 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
            />
            <button
              type="submit"
              disabled={sending || input.trim().length === 0}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white transition-colors hover:bg-teal-700 disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>

          {/* Footer disclaimer */}
          <p className="border-t border-slate-100 px-4 py-2 text-center text-[10px] text-slate-400">
            Powered by AI · For emergencies call {emergencyPhone ?? 'your clinic'}
            {conversationId ? ` · Conversation #${conversationId.slice(0, 8)}` : ''}
          </p>
        </div>
      )}
    </>
  )
}

export { ClinicChatWidget }

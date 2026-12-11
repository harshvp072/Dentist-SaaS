import { useEffect, useRef } from 'react'

export interface UIMessage {
  id: string
  role: 'user' | 'assistant' | 'staff'
  content: string
  createdAt: string
  booking_confirmation?: import('./BookingConfirmationCard').BookingConfirmation
  optimistic?: boolean
  /** Marks an error message that offers a Retry button. */
  retry?: boolean
}

export type PollResultHandler = (messages: UIMessage[], status: string) => void

interface PollResponse {
  messages?: Array<{
    id: string
    role: 'staff' | 'assistant'
    content: string
    created_at: string
  }>
  status?: string
}

/**
 * Polls the AI receptionist edge function for staff replies while a human
 * takeover is active. Never queries the database directly (anon RLS blocks it).
 *
 * Validated by parent task integration; kept framework-free so it can be
 * tested with plain React hooks.
 */
function useConversationPolling(
  clinicSlug: string,
  sessionId: string,
  enabled: boolean,
  onResult: PollResultHandler
): void {
  const onResultRef = useRef(onResult)
  onResultRef.current = onResult

  useEffect(() => {
    if (!enabled || !sessionId) return

    const lastPolledAtRef = { current: new Date().toISOString() }

    let cancelled = false

    const poll = async () => {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-receptionist`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'poll',
              clinic_slug: clinicSlug,
              session_id: sessionId,
              after: lastPolledAtRef.current,
            }),
          }
        )
        if (!res.ok) return
        const data = (await res.json()) as PollResponse
        if (cancelled || !data.messages || data.messages.length === 0) return

        const mapped: UIMessage[] = data.messages.map((m) => ({
          id: m.id,
          role: m.role === 'staff' ? 'staff' : 'assistant',
          content: m.content,
          createdAt: m.created_at,
        }))

        lastPolledAtRef.current = mapped
          .map((m) => m.createdAt)
          .sort()
          .at(-1)!

        onResultRef.current(mapped, data.status ?? 'human_takeover')
      } catch {
        // Network hiccups are non-fatal; the next tick retries.
      }
    }

    const interval = window.setInterval(poll, 5000)

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [clinicSlug, sessionId, enabled])
}

export { useConversationPolling }

import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bot, Wrench } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { ChatMessage } from '@/components/ai'
import { Skeleton } from '@/components/ui/skeleton'

type Message = Database['public']['Tables']['ai_messages']['Row']

const TOOL_LABELS: Record<string, string> = {
  book_appointment: 'booked an appointment',
  check_available_slots: 'checked available slots',
  find_patient_by_phone: 'looked up the patient',
  reschedule_or_cancel_appointment: 'rescheduled / cancelled an appointment',
  escalate_to_dentist: 'escalated to the dentist',
}

export function MessageThread({ conversationId }: { conversationId: string }) {
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const { data: messages, isLoading } = useQuery({
    queryKey: ['ai-messages', conversationId],
    enabled: !!conversationId,
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as Message[]
    },
  })

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  if (isLoading) {
    return (
      <div className="space-y-4 p-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-2/3" />
        ))}
      </div>
    )
  }

  if (!messages || messages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-400">
        <Bot className="h-12 w-12 mb-3 opacity-30" />
        <p className="font-medium">No messages in this conversation</p>
      </div>
    )
  }

  return (
    <div className="space-y-4 p-6 overflow-y-auto flex-1">
      {messages.map(m => {
        if (m.role === 'tool') {
          return (
            <div key={m.id} className="flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] text-slate-500">
                <Wrench className="h-3 w-3" />
                {TOOL_LABELS[m.tool_name ?? ''] ?? m.tool_name ?? 'ran a tool'}
              </span>
            </div>
          )
        }
        return (
          <ChatMessage
            key={m.id}
            role={m.role}
            content={m.content ?? ''}
            createdAt={m.created_at}
          />
        )
      })}
      <div ref={bottomRef} />
    </div>
  )
}

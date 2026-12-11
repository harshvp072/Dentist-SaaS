import { useQuery } from '@tanstack/react-query'
import { Globe, MessageCircle, Inbox } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'
import { Skeleton } from '@/components/ui/skeleton'

type Conversation = Database['public']['Tables']['ai_conversations']['Row']

const STATUS_BADGE: Record<
  Conversation['status'],
  { label: string; classes: string }
> = {
  ai_active:     { label: 'AI',       classes: 'bg-teal-100 text-teal-800' },
  human_takeover:{ label: 'Staff',    classes: 'bg-blue-100 text-blue-700' },
  escalated:     { label: 'Escalated',classes: 'bg-amber-100 text-amber-700' },
  closed:        { label: 'Closed',   classes: 'bg-slate-100 text-slate-500' },
}

function timeAgo(iso: string | null): string {
  if (!iso) return '—'
  const ms = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(ms / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export function ConversationList({
  clinicId, selectedId, onSelect,
}: {
  clinicId: string
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const { data: conversations, isLoading } = useQuery({
    queryKey: ['ai-conversations', clinicId],
    enabled: !!clinicId,
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_conversations')
        .select('*')
        .eq('clinic_id', clinicId)
        .order('last_message_at', { ascending: false, nullsFirst: false })
        .limit(100)
      if (error) throw error
      const rows = (data ?? []) as Conversation[]
      // Escalated conversations always surface at the top
      return [
        ...rows.filter(r => r.status === 'escalated'),
        ...rows.filter(r => r.status !== 'escalated'),
      ]
    },
  })

  if (isLoading) {
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    )
  }

  if (!conversations || conversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-400">
        <Inbox className="h-12 w-12 mb-3 opacity-30" />
        <p className="font-medium">No conversations yet</p>
        <p className="text-xs mt-1">New visitor chats will appear here</p>
      </div>
    )
  }

  return (
    <div className="divide-y">
      {conversations.map(c => {
        const badge = STATUS_BADGE[c.status]
        const selected = c.id === selectedId
        return (
          <button
            key={c.id}
            onClick={() => onSelect(c.id)}
            className={`w-full text-left px-4 py-3 transition-colors hover:bg-slate-50 ${
              selected ? 'bg-teal-50 border-l-2 border-teal-600' : 'border-l-2 border-transparent'
            }`}
          >
            <div className="flex items-center gap-2">
              <p className="font-medium text-slate-800 truncate flex-1">
                {c.visitor_name || 'Visitor'}
              </p>
              <span className="shrink-0 text-[10px] text-slate-400">
                {timeAgo(c.last_message_at)}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {c.channel === 'whatsapp' ? (
                  <MessageCircle className="h-3 w-3" />
                ) : (
                  <Globe className="h-3 w-3" />
                )}
                {c.channel === 'whatsapp' ? 'WhatsApp' : 'Web'}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.classes}`}
              >
                {badge.label}
              </span>
              {c.visitor_phone && (
                <span className="text-[11px] text-slate-400 truncate">{c.visitor_phone}</span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">Last activity {timeAgo(c.last_message_at)}</p>
          </button>
        )
      })}
    </div>
  )
}

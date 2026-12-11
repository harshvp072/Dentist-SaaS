import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Inbox, PauseCircle, PlayCircle, XCircle, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Database } from '@/types/database'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ROIMetricsStrip } from '../components/ROIMetricsStrip'
import { ConversationList } from '../components/ConversationList'
import { MessageThread } from '../components/MessageThread'
import { StaffReplyBox } from '../components/StaffReplyBox'

type Conversation = Database['public']['Tables']['ai_conversations']['Row']

const STATUS_BADGE: Record<
  Conversation['status'],
  { label: string; classes: string }
> = {
  ai_active:     { label: 'AI Active',    classes: 'bg-teal-100 text-teal-800' },
  human_takeover:{ label: 'Staff Taken Over', classes: 'bg-blue-100 text-blue-700' },
  escalated:     { label: 'Escalated',    classes: 'bg-amber-100 text-amber-700' },
  closed:        { label: 'Closed',       classes: 'bg-slate-100 text-slate-500' },
}

export function LiveInboxTab() {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { data: selected } = useQuery({
    queryKey: ['ai-conversation', selectedId],
    enabled: !!selectedId,
    refetchInterval: 10_000,
    queryFn: async () => {
      if (!selectedId) return null
      const { data, error } = await supabase
        .from('ai_conversations')
        .select('*')
        .eq('id', selectedId)
        .maybeSingle()
      if (error) throw error
      return (data ?? null) as Conversation | null
    },
  })

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Conversation['status'] }) => {
      const { error } = await (supabase.from('ai_conversations') as any)
        .update({ status })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      if (clinic?.id) qc.invalidateQueries({ queryKey: ['ai-conversations', clinic.id] })
      if (selectedId) qc.invalidateQueries({ queryKey: ['ai-conversation', selectedId] })
    },
  })

  if (!clinic) return null

  const status = selected?.status ?? null
  const isOpen = status === 'ai_active' || status === 'escalated' || status === 'human_takeover'
  const badge = status ? STATUS_BADGE[status] : null

  return (
    <div className="space-y-4">
      <ROIMetricsStrip clinicId={clinic.id} />

      <div className="grid lg:grid-cols-[380px_1fr] gap-4">
        <Card>
          <CardContent className="p-0">
            <ConversationList
              clinicId={clinic.id}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-0 flex flex-col h-full">
            {!selectedId ? (
              <div className="flex flex-col items-center justify-center py-24 text-slate-400">
                <Inbox className="h-12 w-12 mb-3 opacity-30" />
                <p className="font-medium">Select a conversation to view the thread</p>
              </div>
            ) : (
              <div className="flex flex-col h-full">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-slate-800 truncate">
                      {selected?.visitor_name || 'Visitor'}
                    </p>
                    {badge && (
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    )}
                  </div>
                  {statusMutation.isError && (
                    <p className="text-xs text-red-600">
                      {(statusMutation.error as Error).message}
                    </p>
                  )}
                </div>

                <MessageThread conversationId={selectedId} />

                <div className="border-t border-slate-200 px-4 py-3 flex flex-wrap items-center gap-2">
                  {(status === 'ai_active' || status === 'escalated') && (
                    <Button
                      variant="default"
                      className="bg-amber-500 hover:bg-amber-600 text-white"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ id: selectedId, status: 'human_takeover' })
                      }
                    >
                      <PauseCircle className="h-4 w-4 mr-1.5" />
                      Pause AI / Take Over
                    </Button>
                  )}
                  {status === 'human_takeover' && (
                    <Button
                      variant="default"
                      className="bg-teal-600 hover:bg-teal-700 text-white"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ id: selectedId, status: 'ai_active' })
                      }
                    >
                      <PlayCircle className="h-4 w-4 mr-1.5" />
                      Resume AI
                    </Button>
                  )}
                  {isOpen && (
                    <Button
                      variant="outline"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ id: selectedId, status: 'closed' })
                      }
                    >
                      <XCircle className="h-4 w-4 mr-1.5" />
                      Close Conversation
                    </Button>
                  )}
                  {statusMutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                  )}
                </div>

                {status === 'human_takeover' && (
                  <StaffReplyBox conversationId={selectedId} />
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

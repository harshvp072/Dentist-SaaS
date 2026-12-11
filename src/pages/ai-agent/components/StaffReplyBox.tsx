import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Send, Loader2, Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'

export function StaffReplyBox({
  conversationId, onSent,
}: {
  conversationId: string
  onSent?: () => void
}) {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [justSent, setJustSent] = useState(false)

  const sendMutation = useMutation({
    mutationFn: async (content: string) => {
      if (!clinic?.id) throw new Error('No active clinic')
      const { error: insertError } = await (supabase.from('ai_messages') as any).insert({
        conversation_id: conversationId,
        clinic_id: clinic.id,
        role: 'staff',
        content,
      })
      if (insertError) throw insertError

      const { error: updateError } = await (supabase.from('ai_conversations') as any)
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', conversationId)
      if (updateError) throw updateError
    },
    onSuccess: () => {
      setText('')
      setJustSent(true)
      setTimeout(() => setJustSent(false), 2000)
      qc.invalidateQueries({ queryKey: ['ai-messages', conversationId] })
      qc.invalidateQueries({ queryKey: ['ai-conversations'] })
      onSent?.()
    },
  })

  const canSend = text.trim().length > 0 && !sendMutation.isPending

  function submit() {
    if (!canSend) return
    sendMutation.mutate(text.trim())
  }

  return (
    <div className="border-t border-slate-200 p-3 bg-white">
      {sendMutation.isError && (
        <p className="text-xs text-red-600 mb-2">
          {(sendMutation.error as Error).message}
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          rows={2}
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder="Type your reply as staff… (Enter to send, Shift+Enter for a new line)"
          className="flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button onClick={submit} disabled={!canSend} size="icon" className="h-10 w-10 shrink-0">
          {sendMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : justSent ? (
            <Check className="h-4 w-4" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </div>
      {justSent && <p className="text-[11px] text-teal-600 mt-1.5">Sent ✓</p>}
    </div>
  )
}

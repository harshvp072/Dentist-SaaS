import { useEffect, useState } from 'react'
import { User, Send, Trash2, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export interface RecallDraft {
  follow_up_id:  string
  patient_id:    string
  patient_name:  string
  patient_phone: string
  message_text:  string
  reminder_type: string
  relevant_date?: string | null
}

interface RecallDraftCardProps {
  draft: RecallDraft
  approving?: boolean
  discarding?: boolean
  onApprove: (draft: RecallDraft, editedText: string) => Promise<void>
  onDiscard: (draft: RecallDraft) => Promise<void>
}

export function RecallDraftCard({ draft, approving, discarding, onApprove, onDiscard }: RecallDraftCardProps) {
  const [editedText, setEditedText] = useState(draft.message_text)

  // Re-sync local text when a different draft is rendered in this card slot
  useEffect(() => {
    setEditedText(draft.message_text)
  }, [draft.follow_up_id, draft.message_text])

  const busy = !!approving || !!discarding

  async function handleApprove() {
    await onApprove(draft, editedText)
  }

  async function handleDiscard() {
    await onDiscard(draft)
  }

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        {/* Patient header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-600/10">
              <User className="h-4 w-4 text-teal-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">{draft.patient_name}</p>
              <p className="text-xs text-green-700 bg-green-50 rounded px-1.5 py-0.5 inline-block font-medium">
                {draft.patient_phone}
              </p>
            </div>
          </div>
          {draft.relevant_date ? (
            <p className="text-xs text-slate-400">{draft.relevant_date}</p>
          ) : null}
        </div>

        {/* Editable message */}
        <textarea
          rows={3}
          value={editedText}
          onChange={(e) => setEditedText(e.target.value)}
          disabled={busy}
          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/40 disabled:bg-slate-50"
          placeholder="Recall message text"
        />

        {/* Actions */}
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDiscard}
            disabled={busy}
            className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
          >
            {discarding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Discard
          </Button>
          <Button
            size="sm"
            onClick={handleApprove}
            disabled={busy || !editedText.trim()}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {approving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Approve &amp; Share
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

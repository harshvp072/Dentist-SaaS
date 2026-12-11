import { useState } from 'react'
import { BellRing, CalendarClock, Stethoscope, Star, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardContent } from '@/components/ui/card'
import {
  RecallDraftCard,
  type RecallDraft,
} from '../components/RecallDraftCard'

type RecallType = 'overdue_checkup' | 'pending_treatment' | 'post_visit_review_request'

const RECALL_TYPES: { key: RecallType; label: string; description: string; icon: typeof CalendarClock }[] = [
  {
    key: 'overdue_checkup',
    label: 'Overdue Check-up Recall',
    description: 'Patients overdue for their 6-monthly check-up',
    icon: CalendarClock,
  },
  {
    key: 'pending_treatment',
    label: 'Pending Treatment Nudge',
    description: 'Patients with unfinished treatment plans',
    icon: Stethoscope,
  },
  {
    key: 'post_visit_review_request',
    label: 'Review Request',
    description: 'Ask recent visitors for a Google review',
    icon: Star,
  },
]

// Maps the recall type requested to the reminder_type the Edge Function
// writes onto the follow_up_reminders rows (see REMINDER_TYPE_MAP there)
const RECALL_TO_REMINDER: Record<RecallType, string> = {
  overdue_checkup: 'checkup',
  pending_treatment: 'treatment',
  post_visit_review_request: 'custom',
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('91') && digits.length === 12) return digits
  if (digits.length === 10) return `91${digits}`
  return digits
}

export function RecallDraftsTab() {
  const { clinic } = useAuth()
  const [drafts, setDrafts]       = useState<RecallDraft[]>([])
  const [generating, setGenerating] = useState<RecallType | null>(null)
  const [error, setError]         = useState<string | null>(null)
  const [notifying, setNotifying] = useState<string | null>(null) // follow_up_id being approved/discarded
  const [emptyResult, setEmptyResult] = useState<RecallType | null>(null)

  async function handleGenerate(type: RecallType) {
    if (!clinic?.id || generating) return
    setGenerating(type)
    setError(null)
    setEmptyResult(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-recall-drafts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token}`,
          apikey: session?.access_token ?? '',
        },
        body: JSON.stringify({ clinic_id: clinic.id, recall_type: type }),
      })

      if (res.status === 403) {
        setError("You don't have access to this clinic's drafts.")
        return
      }
      if (!res.ok) {
        setError('Something went wrong while generating drafts. Please try again.')
        return
      }

      const payload = (await res.json()) as { drafts: RecallDraft[]; count: number }

      if (!payload.drafts || payload.drafts.length === 0) {
        setEmptyResult(type)
        return
      }

      // Replace any prior drafts of the same reminder_type mapping to avoid duplicates
      const mappedType = RECALL_TO_REMINDER[type] ?? type
      const kept = drafts.filter((d) => d.reminder_type !== mappedType)
      setDrafts([...kept, ...payload.drafts])
    } catch {
      setError('Something went wrong while generating drafts. Please try again.')
    } finally {
      setGenerating(null)
    }
  }

  async function handleApprove(draft: RecallDraft, editedText: string) {
    setNotifying(draft.follow_up_id)
    setError(null)
    try {
      const { error: updateError } = await (supabase.from('follow_up_reminders') as any)
        .update({ status: 'sent', message: editedText })
        .eq('id', draft.follow_up_id)
      if (updateError) throw updateError

      window.open(
        `https://wa.me/${normalizeIndianPhone(draft.patient_phone)}?text=${encodeURIComponent(editedText)}`,
        '_blank',
      )
      setDrafts((prev) => prev.filter((d) => d.follow_up_id !== draft.follow_up_id))
    } catch {
      setError('Could not mark the reminder as sent. Please try again.')
    } finally {
      setNotifying(null)
    }
  }

  async function handleDiscard(draft: RecallDraft) {
    setNotifying(draft.follow_up_id)
    setError(null)
    try {
      const { error: deleteError } = await (supabase.from('follow_up_reminders') as any)
        .delete()
        .eq('id', draft.follow_up_id)
      if (deleteError) throw deleteError
      setDrafts((prev) => prev.filter((d) => d.follow_up_id !== draft.follow_up_id))
    } catch {
      setError('Could not discard this draft. Please try again.')
    } finally {
      setNotifying(null)
    }
  }

  const hasDrafts = drafts.length > 0

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {/* Generate buttons */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {RECALL_TYPES.map(({ key, label, description, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => handleGenerate(key)}
            disabled={!!generating}
            className="group rounded-xl border bg-white p-4 text-left transition-colors hover:border-teal-300 hover:bg-teal-50/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600/10">
                {generating === key ? (
                  <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                ) : (
                  <Icon className="h-4 w-4 text-teal-600" />
                )}
              </div>
              <p className="text-sm font-semibold text-slate-900">{label}</p>
            </div>
            <p className="mt-2 text-xs text-slate-500">{description}</p>
          </button>
        ))}
      </div>

      {emptyResult ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-slate-500">
            No patients currently qualify for this recall.
          </CardContent>
        </Card>
      ) : null}

      {/* Drafts or empty state */}
      {hasDrafts ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {drafts.map((draft) => (
            <RecallDraftCard
              key={draft.follow_up_id}
              draft={draft}
              approving={notifying === draft.follow_up_id}
              discarding={notifying === draft.follow_up_id}
              onApprove={handleApprove}
              onDiscard={handleDiscard}
            />
          ))}
        </div>
      ) : !emptyResult ? (
        <Card>
          <CardContent className="p-10 text-center">
            <BellRing className="mx-auto mb-3 h-10 w-10 text-slate-300" />
            <p className="font-medium text-slate-700">Recall Drafts</p>
            <p className="mt-1 text-sm text-slate-400">
              Generate AI-drafted WhatsApp recall messages for your patients
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}

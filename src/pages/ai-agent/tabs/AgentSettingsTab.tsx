import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import {
  Bot, Power, Loader2, CheckCircle2, CalendarCheck, Plus, X, Gauge,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Database, FAQEntry } from '@/types/database'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

type AISettingsRow = Database['public']['Tables']['clinic_ai_settings']['Row']

const TONES = [
  { value: 'warm_professional', label: 'Warm & Professional' },
  { value: 'formal',            label: 'Formal' },
  { value: 'friendly_casual',   label: 'Friendly & Casual' },
] as const

interface FormState {
  enabled:            boolean
  assistant_name:      string
  tone:                'warm_professional' | 'formal' | 'friendly_casual'
  welcome_message:     string
  emergency_phone:     string
  auto_book_enabled:   boolean
  custom_faqs:         FAQEntry[]
}

const DEFAULTS = (clinicPhone?: string | null): FormState => ({
  enabled: false,
  assistant_name: 'DentFlow Assistant',
  tone: 'warm_professional',
  welcome_message: '',
  emergency_phone: clinicPhone ?? '',
  auto_book_enabled: true,
  custom_faqs: [],
})

export function AgentSettingsTab() {
  const { clinic, profile } = useAuth()
  const qc = useQueryClient()

  const readOnly = profile?.role === 'receptionist' || profile?.role === 'staff'

  const [form,     setForm]     = useState<FormState>(DEFAULTS(clinic?.phone))
  const [snapshot, setSnapshot] = useState('')
  const [saving,   setSaving]   = useState(false)
  const [saved,    setSaved]    = useState(false)
  const [error,    setError]    = useState('')

  const { data: settings, isLoading } = useQuery({
    queryKey: ['ai-settings', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('clinic_ai_settings')
        .select('*')
        .eq('clinic_id', clinic!.id)
        .maybeSingle()
      if (err) throw err
      return data as AISettingsRow | null
    },
  })

  // Populate local form state from the loaded row (or defaults)
  useEffect(() => {
    if (!clinic) return
    const next: FormState = settings
      ? {
          enabled:          settings.enabled ?? false,
          assistant_name:   settings.assistant_name ?? 'DentFlow Assistant',
          tone:             settings.tone ?? 'warm_professional',
          welcome_message:  settings.welcome_message ?? '',
          emergency_phone:  settings.emergency_phone ?? '',
          auto_book_enabled: settings.auto_book_enabled ?? true,
          custom_faqs:      settings.custom_faqs ?? [],
        }
      : DEFAULTS(clinic.phone)
    setForm(next)
    setSnapshot(JSON.stringify(next))
  }, [settings, clinic])

  const isDirty = JSON.stringify(form) !== snapshot

  const quota = settings
    ? {
        used:      settings.messages_used_this_month ?? 0,
        limit:     settings.monthly_message_limit ?? 0,
        resetAt:   settings.quota_reset_at,
      }
    : null
  const quotaPct = quota && quota.limit > 0 ? Math.min(100, (quota.used / quota.limit) * 100) : 0

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(f => ({ ...f, [key]: value }))
  }

  function updateFaq(index: number, patch: Partial<FAQEntry>) {
    setForm(f => ({
      ...f,
      custom_faqs: f.custom_faqs.map((faq, i) => (i === index ? { ...faq, ...patch } : faq)),
    }))
  }

  function addFaq() {
    setForm(f => ({ ...f, custom_faqs: [...f.custom_faqs, { question: '', answer: '' }] }))
  }

  function removeFaq(index: number) {
    setForm(f => ({ ...f, custom_faqs: f.custom_faqs.filter((_, i) => i !== index) }))
  }

  async function handleSave() {
    if (!clinic?.id || readOnly) return
    setSaving(true); setError(''); setSaved(false)
    try {
      // `as any` matches the codebase convention (see StaffReplyBox, ExpensesPage) —
      // the hand-maintained Database type lacks Relationships, so typed inserts resolve to never[]
      const { error: err } = await (supabase.from('clinic_ai_settings') as any).upsert({
        clinic_id: clinic.id,
        enabled:           form.enabled,
        assistant_name:    form.assistant_name,
        tone:              form.tone,
        welcome_message:   form.welcome_message || null,
        emergency_phone:   form.emergency_phone || null,
        auto_book_enabled: form.auto_book_enabled,
        custom_faqs:       form.custom_faqs.filter(f => f.question.trim() && f.answer.trim()),
      }, { onConflict: 'clinic_id' })
      if (err) throw err
      await qc.invalidateQueries({ queryKey: ['ai-settings', clinic.id] })
      setSnapshot(JSON.stringify(form))
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-xl border bg-white p-10 text-slate-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading settings…
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Assistant Settings</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {readOnly ? 'View-only: only owners and dentists can change these settings.' : 'Configure how your AI receptionist talks to patients.'}
        </p>
      </div>

      {/* Quota meter (read-only) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Gauge className="h-4 w-4 text-teal-600" /> Monthly Message Quota
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-teal-500 transition-all"
              style={{ width: `${quotaPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {quota ? `${quota.used} of ${quota.limit} messages used` : 'No quota information yet'}
            </span>
            {quota?.resetAt && (
              <span className="flex items-center gap-1">
                <CalendarCheck className="h-3 w-3" />
                Resets {format(new Date(quota.resetAt), 'dd MMM yyyy')}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <form onSubmit={e => { e.preventDefault(); handleSave() }} className="space-y-4">

        {/* Assistant card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Bot className="h-4 w-4 text-teal-600" /> Assistant
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-slate-800 flex items-center gap-2">
                  <Power className="h-4 w-4 text-teal-600" /> AI Assistant Enabled
                </p>
                <p className="text-xs text-slate-400 mt-0.5">Turn the patient-facing assistant on or off</p>
              </div>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => set('enabled', !form.enabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  form.enabled ? 'bg-teal-600' : 'bg-slate-300'
                } ${readOnly ? 'cursor-not-allowed opacity-60' : ''}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  form.enabled ? 'translate-x-6' : 'translate-x-1'
                }`} />
              </button>
            </div>

            <div className="space-y-1.5">
              <Label>Assistant Name</Label>
              <Input
                value={form.assistant_name}
                disabled={readOnly}
                onChange={e => set('assistant_name', e.target.value)}
                placeholder="DentFlow Assistant"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Welcome Message</Label>
              <textarea
                value={form.welcome_message}
                disabled={readOnly}
                onChange={e => set('welcome_message', e.target.value)}
                rows={3}
                placeholder="Hi! I'm the clinic assistant. How can I help you today?"
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Tone</Label>
              <select
                value={form.tone}
                disabled={readOnly}
                onChange={e => set('tone', e.target.value as FormState['tone'])}
                className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                {TONES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Emergency Phone</Label>
              <Input
                value={form.emergency_phone}
                disabled={readOnly}
                onChange={e => set('emergency_phone', e.target.value)}
                placeholder="+91 98765 43210"
              />
              <p className="text-xs text-slate-400">Shown to patients for urgent dental issues</p>
            </div>
          </CardContent>
        </Card>

        {/* Booking card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Booking</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-slate-800">Auto-Book Appointments</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  When off, the assistant asks patients to call the clinic instead of booking
                </p>
              </div>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => set('auto_book_enabled', !form.auto_book_enabled)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  form.auto_book_enabled ? 'bg-teal-600' : 'bg-slate-300'
                } ${readOnly ? 'cursor-not-allowed opacity-60' : ''}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  form.auto_book_enabled ? 'translate-x-6' : 'translate-x-1'
                }`} />
              </button>
            </div>
          </CardContent>
        </Card>

        {/* Custom FAQs */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Custom FAQs</CardTitle>
            <CardDescription>
              Extra questions the assistant can answer with your exact wording
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {form.custom_faqs.length === 0 && (
              <p className="text-sm text-slate-400">No custom FAQs yet. Add common patient questions below.</p>
            )}
            {form.custom_faqs.map((faq, i) => (
              <div key={i} className="rounded-lg border border-slate-200 p-3 space-y-2 relative">
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => removeFaq(i)}
                    className="absolute top-2 right-2 rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-500"
                    aria-label="Remove FAQ"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <div className="space-y-1.5">
                  <Label className="text-xs">Question</Label>
                  <Input
                    value={faq.question}
                    disabled={readOnly}
                    onChange={e => updateFaq(i, { question: e.target.value })}
                    placeholder="Do you accept insurance?"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Answer</Label>
                  <textarea
                    value={faq.answer}
                    disabled={readOnly}
                    onChange={e => updateFaq(i, { answer: e.target.value })}
                    rows={2}
                    placeholder="Yes, we accept most major insurance providers…"
                    className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none disabled:opacity-60"
                  />
                </div>
              </div>
            ))}
            {!readOnly && (
              <Button type="button" variant="outline" size="sm" onClick={addFaq}>
                <Plus className="h-4 w-4" /> Add FAQ
              </Button>
            )}
          </CardContent>
        </Card>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</div>
        )}

        {!readOnly && (
          <div className="flex justify-end gap-3">
            {saved && (
              <span className="flex items-center gap-1 text-sm text-teal-600">
                <CheckCircle2 className="h-4 w-4" /> Saved
              </span>
            )}
            <Button type="submit" disabled={saving || !isDirty}>
              {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save Changes'}
            </Button>
          </div>
        )}
      </form>
    </div>
  )
}

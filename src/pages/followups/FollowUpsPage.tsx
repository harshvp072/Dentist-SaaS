import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Bell, Plus, Search, Send, CheckCircle2, XCircle, Clock, X, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'

const schema = z.object({
  patient_id:    z.string().min(1, 'Select a patient'),
  reminder_type: z.enum(['appointment', 'treatment', 'cleaning', 'checkup', 'birthday', 'custom']),
  channel:       z.enum(['whatsapp', 'email', 'sms']),
  message:       z.string().min(5, 'Message required'),
  scheduled_at:  z.string().min(1, 'Schedule date required'),
})
type FormData = z.infer<typeof schema>

interface PatientOption { id: string; full_name: string; phone: string }

const STATUS_CONFIG: Record<string, { label: string; variant: any; icon: React.ComponentType<any> }> = {
  pending:   { label: 'Pending',   variant: 'warning',     icon: Clock },
  sent:      { label: 'Sent',      variant: 'info',        icon: Send },
  delivered: { label: 'Delivered', variant: 'success',     icon: CheckCircle2 },
  failed:    { label: 'Failed',    variant: 'destructive', icon: XCircle },
}

const TEMPLATES: Record<string, string> = {
  appointment: "Hi {name}, your appointment at {clinic} is scheduled. Please arrive on time. Reply STOP to unsubscribe.",
  cleaning:    "Hi {name}, it's been 6 months since your last cleaning at {clinic}. Time for a check-up! Reply STOP to unsubscribe.",
  checkup:     "Hi {name}, your annual dental check-up is due at {clinic}. Book your appointment today! Reply STOP to unsubscribe.",
  birthday:    "Dear {name}, wishing you a very Happy Birthday from {clinic}! 🎂 Stay smiling!",
  treatment:   "Hi {name}, you have a pending treatment at {clinic}. Would you like to schedule it? Reply STOP to unsubscribe.",
  custom:      "",
}

export function FollowUpsPage() {
  const { clinic } = useAuth()
  const qc = useQueryClient()
  const [showAdd, setShowAdd]       = useState(false)
  const [patientSearch, setPatientSearch] = useState('')
  const [showDrop, setShowDrop]     = useState(false)
  const [selPatient, setSelPatient] = useState<PatientOption | null>(null)
  const [saving, setSaving]         = useState(false)
  const [formError, setFormError]   = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const { data: reminders, isLoading } = useQuery({
    queryKey: ['reminders', clinic?.id, statusFilter],
    enabled: !!clinic?.id,
    queryFn: async () => {
      let q = supabase.from('follow_up_reminders')
        .select('*, patients(full_name, phone)')
        .eq('clinic_id', clinic!.id)
        .order('scheduled_at', { ascending: false }).limit(50)
      if (statusFilter !== 'all') q = q.eq('status', statusFilter)
      const { data, error } = await q
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; reminder_type: string; channel: string; message: string | null
        scheduled_at: string; status: string
        patients: { full_name: string; phone: string } | null
      }>
    },
  })

  const { data: patients } = useQuery({
    queryKey: ['patient-search-fu', patientSearch, clinic?.id],
    enabled: patientSearch.length >= 2 && !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('patients')
        .select('id,full_name,phone').eq('clinic_id', clinic!.id)
        .or(`full_name.ilike.%${patientSearch}%,phone.ilike.%${patientSearch}%`).limit(5)
      return (data ?? []) as PatientOption[]
    },
  })

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      reminder_type: 'appointment', channel: 'whatsapp',
      scheduled_at: format(new Date(Date.now() + 86400000), "yyyy-MM-dd'T'HH:mm"),
    },
  })

  const reminderType = watch('reminder_type')

  function applyTemplate(type: string) {
    const tpl = TEMPLATES[type] ?? ''
    const msg = tpl
      .replace('{name}', selPatient?.full_name ?? 'Patient')
      .replace('{clinic}', clinic?.name ?? 'our clinic')
    setValue('message', msg)
  }

  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setFormError('')
    try {
      const { error } = await (supabase.from('follow_up_reminders') as any).insert({
        clinic_id:    clinic.id,
        patient_id:   data.patient_id,
        reminder_type: data.reminder_type,
        channel:      data.channel,
        message:      data.message,
        scheduled_at: new Date(data.scheduled_at).toISOString(),
        status:       'pending',
      })
      if (error) throw error
      reset(); setSelPatient(null); setShowAdd(false)
      qc.invalidateQueries({ queryKey: ['reminders'] })
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : 'Failed to schedule')
    } finally {
      setSaving(false)
    }
  }

  const stats = {
    pending:   reminders?.filter(r => r.status === 'pending').length ?? 0,
    sent:      reminders?.filter(r => r.status === 'sent').length ?? 0,
    delivered: reminders?.filter(r => r.status === 'delivered').length ?? 0,
    failed:    reminders?.filter(r => r.status === 'failed').length ?? 0,
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Follow-ups & Reminders</h1>
          <p className="text-sm text-slate-500 mt-0.5">Schedule patient communications</p>
        </div>
        <Button onClick={() => setShowAdd(v => !v)}>
          <Plus className="h-4 w-4" /> New Reminder
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-3">
        {Object.entries(stats).map(([key, val]) => {
          const sc = STATUS_CONFIG[key]; void sc // used in JSX above
          return (
            <Card key={key} className="cursor-pointer" onClick={() => setStatusFilter(key)}>
              <CardContent className="p-4 text-center">
                <p className="text-xs text-slate-400 capitalize">{key}</p>
                <p className="text-2xl font-bold text-slate-800 mt-0.5">{val}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* WhatsApp notice */}
      <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-sm text-blue-800">
        <p className="font-semibold mb-1">WhatsApp Integration</p>
        <p className="text-xs text-blue-700">
          Reminders are queued here. Connect your WhatsApp Business API in
          <strong> Settings → Integrations</strong> to enable automatic delivery.
          Until then, you can manually send using the message template.
        </p>
      </div>

      {/* Add form */}
      {showAdd && (
        <Card className="border-teal-200">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Schedule Reminder</CardTitle>
              <button onClick={() => { setShowAdd(false); reset(); setSelPatient(null) }}
                className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {/* Patient */}
              <div className="space-y-1.5">
                <Label>Patient <span className="text-red-500">*</span></Label>
                {selPatient ? (
                  <div className="flex items-center justify-between rounded-lg border bg-teal-50 border-teal-200 px-3 py-2">
                    <p className="text-sm font-medium text-teal-900">{selPatient.full_name} · {selPatient.phone}</p>
                    <button type="button" onClick={() => { setSelPatient(null); setValue('patient_id', '') }}
                      className="text-xs text-teal-600 underline">Change</button>
                  </div>
                ) : (
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input className="pl-9" placeholder="Search patient…" value={patientSearch}
                      onChange={e => { setPatientSearch(e.target.value); setShowDrop(true) }}
                      onFocus={() => setShowDrop(true)} />
                    {showDrop && patients && patients.length > 0 && (
                      <div className="absolute z-20 w-full mt-1 rounded-lg border bg-white shadow-lg">
                        {patients.map(p => (
                          <button key={p.id} type="button" className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm"
                            onClick={() => { setSelPatient(p); setValue('patient_id', p.id); applyTemplate(reminderType); setPatientSearch(''); setShowDrop(false) }}>
                            <span className="font-medium">{p.full_name}</span>
                            <span className="text-slate-400 ml-2 text-xs">{p.phone}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {errors.patient_id && <p className="text-xs text-red-500">{errors.patient_id.message}</p>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Type</Label>
                  <select {...register('reminder_type')} onChange={e => { setValue('reminder_type', e.target.value as any); applyTemplate(e.target.value) }}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="appointment">Appointment Reminder</option>
                    <option value="cleaning">Cleaning Reminder</option>
                    <option value="checkup">Annual Check-up</option>
                    <option value="treatment">Pending Treatment</option>
                    <option value="birthday">Birthday Greeting</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Channel</Label>
                  <select {...register('channel')}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                    <option value="sms">SMS</option>
                  </select>
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label>Schedule Date & Time</Label>
                  <Input type="datetime-local" {...register('scheduled_at')} />
                  {errors.scheduled_at && <p className="text-xs text-red-500">{errors.scheduled_at.message}</p>}
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label>Message</Label>
                  <textarea {...register('message')} rows={3}
                    className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
                  {errors.message && <p className="text-xs text-red-500">{errors.message.message}</p>}
                </div>
              </div>

              {formError && <p className="text-xs text-red-600">{formError}</p>}
              <div className="flex justify-end gap-3">
                <Button type="button" variant="outline" onClick={() => { setShowAdd(false); reset(); setSelPatient(null) }}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Scheduling…</> : 'Schedule Reminder'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filter */}
      <div className="flex gap-1 p-0.5 rounded-lg border bg-white w-fit">
        {['all', 'pending', 'sent', 'delivered', 'failed'].map(s => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors capitalize ${
              statusFilter === s ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-800'
            }`}>{s}</button>
        ))}
      </div>

      {/* List */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">{Array.from({length:4}).map((_,i) => <Skeleton key={i} className="h-14 w-full"/>)}</div>
          ) : !reminders || reminders.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <Bell className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No reminders scheduled</p>
              <Button className="mt-4" onClick={() => setShowAdd(true)}>Schedule Reminder</Button>
            </div>
          ) : (
            <div className="divide-y">
              {reminders.map(r => {
                const sc = STATUS_CONFIG[r.status] ?? STATUS_CONFIG.pending
                const Icon = sc.icon
                return (
                  <div key={r.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-full shrink-0 ${
                      r.status === 'delivered' ? 'bg-green-100' :
                      r.status === 'failed' ? 'bg-red-100' :
                      r.status === 'sent' ? 'bg-blue-100' : 'bg-yellow-100'
                    }`}>
                      <Icon className={`h-4 w-4 ${
                        r.status === 'delivered' ? 'text-green-600' :
                        r.status === 'failed' ? 'text-red-500' :
                        r.status === 'sent' ? 'text-blue-600' : 'text-yellow-600'
                      }`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-slate-800">{r.patients?.full_name ?? 'Unknown'}</p>
                        <span className="text-xs text-slate-400 capitalize">{r.reminder_type.replace('_', ' ')}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">
                        {r.channel.toUpperCase()} · {formatDate(r.scheduled_at)}
                        {r.message ? ` · ${r.message.slice(0, 60)}…` : ''}
                      </p>
                    </div>
                    <Badge variant={sc.variant}>{sc.label}</Badge>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

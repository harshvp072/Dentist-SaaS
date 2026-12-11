import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
// no useQuery needed — patient lookup is done imperatively on phone blur
import {
  ArrowLeft, Loader2, CheckCircle2, CalendarDays,
  User, Phone, AlertTriangle,
} from 'lucide-react'
import { format, addMinutes, parse } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

// ── Schema ────────────────────────────────────────────────────────────────────
const schema = z.object({
  // Patient fields
  full_name:        z.string().min(2, 'Patient name required'),
  phone:            z.string().min(10, 'Enter 10-digit phone number'),
  // Appointment fields
  appointment_date: z.string().min(1, 'Select a date'),
  start_time:       z.string().min(1, 'Select a time'),
  treatment_type:   z.string().optional(),
  notes:            z.string().optional(),
})
type FormData = z.infer<typeof schema>

const TREATMENT_TYPES = [
  'Consultation', 'Dental Cleaning', 'Root Canal Treatment', 'Dental Filling',
  'Tooth Extraction', 'Teeth Whitening', 'Crown / Bridge', 'Braces / Orthodontics',
  'Dental Implant', 'Gum Treatment', 'X-Ray', 'Other',
]

const TIME_SLOTS = Array.from({ length: 22 }, (_, i) => {
  const mins = 9 * 60 + i * 30
  return `${String(Math.floor(mins / 60)).padStart(2,'0')}:${String(mins % 60).padStart(2,'0')}`
})

interface ExistingPatient { id: string; full_name: string; phone: string; patient_number: string }

export function QuickBookPage() {
  const { clinic } = useAuth()
  const navigate   = useNavigate()
  const [saving, setSaving]       = useState(false)
  const [serverError, setServerError] = useState('')
  const [done, setDone]           = useState(false)
  const [existingPatient, setExistingPatient] = useState<ExistingPatient | null>(null)
  const [checkingPhone, setCheckingPhone]     = useState(false)

  const { register, handleSubmit, watch, setValue, getValues,
    formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { appointment_date: format(new Date(), 'yyyy-MM-dd') },
  })

  const watchTime = watch('start_time')

  // ── Phone blur — check if patient already exists ──────────────────────────
  async function onPhoneBlur() {
    const phone = getValues('phone')
    if (!phone || phone.length < 10 || !clinic?.id) return
    setCheckingPhone(true)
    setExistingPatient(null)
    const { data } = await supabase.from('patients')
      .select('id, full_name, phone, patient_number')
      .eq('clinic_id', clinic.id).eq('phone', phone).eq('is_active', true)
      .maybeSingle()
    if (data) {
      const p = data as ExistingPatient
      setExistingPatient(p)
      setValue('full_name', p.full_name) // auto-fill name from existing record
    }
    setCheckingPhone(false)
  }

  // ── Submit ────────────────────────────────────────────────────────────────
  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setServerError('')
    try {
      let patientId: string

      if (existingPatient) {
        // Reuse existing patient
        patientId = existingPatient.id
      } else {
        // Create new patient
        const { count } = await supabase.from('patients')
          .select('*', { count: 'exact', head: true }).eq('clinic_id', clinic.id)
        const patient_number = `P-${String((count ?? 0) + 1).padStart(4, '0')}`

        const { data: newPatient, error: pErr } = await (supabase.from('patients') as any)
          .insert({
            clinic_id: clinic.id, patient_number,
            full_name: data.full_name, phone: data.phone, is_active: true,
          }).select('id').single()
        if (pErr) throw pErr
        patientId = (newPatient as { id: string }).id
      }

      // Book appointment
      const end = format(addMinutes(parse(data.start_time, 'HH:mm', new Date()), 30), 'HH:mm')
      const { error: aErr } = await (supabase.from('appointments') as any).insert({
        clinic_id:        clinic.id,
        patient_id:       patientId,
        appointment_date: data.appointment_date,
        start_time:       data.start_time,
        end_time:         end,
        duration_minutes: 30,
        treatment_type:   data.treatment_type || null,
        notes:            data.notes || null,
        status:           'scheduled',
      })
      if (aErr) throw aErr

      setDone(true)
    } catch (e: unknown) {
      setServerError(e instanceof Error ? e.message : 'Failed to book')
    } finally {
      setSaving(false)
    }
  }

  // ── Success screen ────────────────────────────────────────────────────────
  if (done) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] text-center animate-fade-in">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-teal-100 mb-5">
          <CheckCircle2 className="h-10 w-10 text-teal-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">Appointment Booked!</h2>
        <p className="text-slate-500 mt-2 max-w-xs">
          {existingPatient
            ? `Appointment added for ${existingPatient.full_name}.`
            : `New patient added and appointment booked.`}
        </p>
        <div className="flex gap-3 mt-6">
          <Button variant="outline" onClick={() => { setDone(false); setExistingPatient(null) }}>
            Book Another
          </Button>
          <Button onClick={() => navigate('/appointments')}>
            View Schedule
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-xl mx-auto space-y-5 animate-fade-in">

      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/appointments"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quick Book</h1>
          <p className="text-sm text-slate-500 mt-0.5">New or existing patient — one form, done in seconds</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

        {/* Patient details */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <User className="h-4 w-4 text-teal-600" /> Patient
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">

            {/* Phone first — drives duplicate detection */}
            <div className="space-y-1.5">
              <Label>Phone Number <span className="text-red-500">*</span></Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  className="pl-9"
                  placeholder="10-digit mobile number"
                  {...register('phone')}
                  onBlur={onPhoneBlur}
                />
                {checkingPhone && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-slate-400" />
                )}
              </div>
              {errors.phone && <p className="text-xs text-red-500">{errors.phone.message}</p>}

              {/* Existing patient banner */}
              {existingPatient && (
                <div className="flex items-center gap-2 rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 mt-1">
                  <CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" />
                  <div className="text-sm">
                    <span className="font-medium text-teal-800">Existing patient found: </span>
                    <span className="text-teal-700">{existingPatient.full_name} · {existingPatient.patient_number}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Name — auto-filled if existing, editable for new */}
            <div className="space-y-1.5">
              <Label>
                Patient Name <span className="text-red-500">*</span>
                {existingPatient && (
                  <span className="ml-2 text-xs text-teal-600 font-normal">(auto-filled)</span>
                )}
              </Label>
              <Input
                placeholder="Full name"
                {...register('full_name')}
                className={existingPatient ? 'bg-teal-50 text-teal-800' : ''}
                readOnly={!!existingPatient}
              />
              {errors.full_name && <p className="text-xs text-red-500">{errors.full_name.message}</p>}
            </div>
          </CardContent>
        </Card>

        {/* Appointment details */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-teal-600" /> Appointment
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">

            <div className="space-y-1.5">
              <Label>Date <span className="text-red-500">*</span></Label>
              <Input
                type="date"
                min={format(new Date(), 'yyyy-MM-dd')}
                {...register('appointment_date')}
              />
              {errors.appointment_date && <p className="text-xs text-red-500">{errors.appointment_date.message}</p>}
            </div>

            {/* Time slots */}
            <div className="space-y-1.5">
              <Label>Time <span className="text-red-500">*</span></Label>
              <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-7">
                {TIME_SLOTS.map(slot => (
                  <button
                    key={slot} type="button"
                    onClick={() => setValue('start_time', slot)}
                    className={cn(
                      'rounded-lg border py-1.5 text-xs font-medium transition-colors',
                      watchTime === slot
                        ? 'bg-teal-600 border-teal-600 text-white'
                        : 'border-slate-200 text-slate-600 hover:border-teal-300 hover:text-teal-700'
                    )}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              {errors.start_time && <p className="text-xs text-red-500">{errors.start_time.message}</p>}
            </div>

            {/* Treatment type */}
            <div className="space-y-1.5">
              <Label>Treatment <span className="text-slate-400 font-normal text-xs">(optional)</span></Label>
              <select
                {...register('treatment_type')}
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Select treatment</option>
                {TREATMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label>Notes <span className="text-slate-400 font-normal text-xs">(optional)</span></Label>
              <textarea
                {...register('notes')}
                rows={2}
                placeholder="Any notes for this appointment…"
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
              />
            </div>
          </CardContent>
        </Card>

        {serverError && (
          <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
            <AlertTriangle className="h-4 w-4 shrink-0" />{serverError}
          </div>
        )}

        <Button type="submit" className="w-full" size="lg" disabled={saving}>
          {saving
            ? <><Loader2 className="h-4 w-4 animate-spin" /> Booking…</>
            : <><CheckCircle2 className="h-4 w-4" /> Book Appointment</>}
        </Button>

        <p className="text-center text-xs text-slate-400">
          New patients are automatically added to your patient list
        </p>
      </form>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Loader2, Search, AlertTriangle, CalendarDays } from 'lucide-react'
import { format, addMinutes, parse } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

const schema = z.object({
  patient_id:     z.string().min(1, 'Select a patient'),
  doctor_id:      z.string().optional(),
  appointment_date: z.string().min(1, 'Select a date'),
  start_time:     z.string().min(1, 'Select a time'),
  duration_minutes: z.coerce.number().min(15).max(240),
  treatment_type: z.string().optional(),
  notes:          z.string().optional(),
})
type FormData = z.infer<typeof schema>

interface PatientOption { id: string; full_name: string; phone: string; patient_number: string }
interface DoctorOption  { id: string; full_name: string }
interface ConflictAppt  { id: string; start_time: string; end_time: string; patients: { full_name: string } | null }

const TREATMENT_TYPES = [
  'Consultation', 'Dental Cleaning', 'Root Canal Treatment', 'Dental Filling',
  'Tooth Extraction', 'Dental Implant', 'Braces / Orthodontics', 'Teeth Whitening',
  'Crown / Bridge', 'Dentures', 'Gum Treatment', 'X-Ray', 'Other',
]

const DURATIONS = [15, 30, 45, 60, 90, 120]

const TIME_SLOTS = Array.from({ length: 26 }, (_, i) => {
  const totalMins = 8 * 60 + i * 30
  const h = Math.floor(totalMins / 60)
  const m = totalMins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
})

export function BookAppointmentPage() {
  const { clinic } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const prePatientId = searchParams.get('patient') ?? ''

  const [patientSearch, setPatientSearch] = useState('')
  const [showPatientDropdown, setShowPatientDropdown] = useState(false)
  const [selectedPatient, setSelectedPatient] = useState<PatientOption | null>(null)
  const [conflict, setConflict] = useState<ConflictAppt | null>(null)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState('')

  const {
    register, handleSubmit, setValue, watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      patient_id: prePatientId,
      duration_minutes: 30,
      appointment_date: format(new Date(), 'yyyy-MM-dd'),
    },
  })

  const watchDate    = watch('appointment_date')
  const watchTime    = watch('start_time')
  const watchDuration = watch('duration_minutes')
  const watchDoctor  = watch('doctor_id')

  // ── Load pre-selected patient ──────────────────────────────────────────────
  useEffect(() => {
    if (!prePatientId || !clinic?.id) return
    supabase.from('patients').select('id,full_name,phone,patient_number')
      .eq('id', prePatientId).single()
      .then(({ data }) => { if (data) setSelectedPatient(data as PatientOption) })
  }, [prePatientId, clinic?.id])

  // ── Patient search ─────────────────────────────────────────────────────────
  const { data: patientResults } = useQuery({
    queryKey: ['patient-search', patientSearch, clinic?.id],
    enabled: patientSearch.length >= 2 && !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('patients')
        .select('id,full_name,phone,patient_number')
        .eq('clinic_id', clinic!.id)
        .or(`full_name.ilike.%${patientSearch}%,phone.ilike.%${patientSearch}%`)
        .limit(6)
      return (data ?? []) as PatientOption[]
    },
  })

  // ── Doctors ────────────────────────────────────────────────────────────────
  const { data: doctors } = useQuery({
    queryKey: ['clinic-doctors', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('clinic_members')
        .select('user_id, profiles!inner(id, full_name)')
        .eq('clinic_id', clinic!.id)
        .in('role', ['dentist', 'clinic_owner'])
        .eq('is_active', true)
      return (data ?? []).map((d: any) => ({
        id: d.profiles.id,
        full_name: d.profiles.full_name,
      })) as DoctorOption[]
    },
  })

  // ── Conflict check ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!watchDate || !watchTime || !watchDoctor || !clinic?.id) { setConflict(null); return }
    const end = format(addMinutes(parse(watchTime, 'HH:mm', new Date()), watchDuration ?? 30), 'HH:mm')
    supabase.from('appointments')
      .select('id,start_time,end_time,patients(full_name)')
      .eq('clinic_id', clinic.id)
      .eq('doctor_id', watchDoctor)
      .eq('appointment_date', watchDate)
      .not('status', 'in', '("cancelled","no_show")')
      .then(({ data }) => {
        const c = (data ?? []).find((a: any) => {
          const aStart = a.start_time.slice(0, 5)
          const aEnd   = a.end_time.slice(0, 5)
          return watchTime < aEnd && end > aStart
        })
        setConflict(c ? c as unknown as ConflictAppt : null)
      })
  }, [watchDate, watchTime, watchDuration, watchDoctor, clinic?.id])

  // ── Submit ─────────────────────────────────────────────────────────────────
  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true)
    setServerError('')
    try {
      const end = format(
        addMinutes(parse(data.start_time, 'HH:mm', new Date()), data.duration_minutes),
        'HH:mm'
      )
      const { error } = await supabase.from('appointments').insert({
        clinic_id:        clinic.id,
        patient_id:       data.patient_id,
        doctor_id:        data.doctor_id || null,
        appointment_date: data.appointment_date,
        start_time:       data.start_time,
        end_time:         end,
        duration_minutes: data.duration_minutes,
        treatment_type:   data.treatment_type || null,
        notes:            data.notes || null,
        status:           'scheduled',
      } as any)
      if (error) throw error
      navigate('/appointments')
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Failed to book appointment')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">

      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/appointments"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Book Appointment</h1>
          <p className="text-sm text-slate-500">Schedule a new patient visit</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

        {/* Patient selection */}
        <Card>
          <CardHeader><CardTitle className="text-sm">Patient</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {selectedPatient ? (
              <div className="flex items-center justify-between rounded-lg border bg-teal-50 border-teal-200 px-4 py-3">
                <div>
                  <p className="font-medium text-teal-900">{selectedPatient.full_name}</p>
                  <p className="text-xs text-teal-600">{selectedPatient.phone} · {selectedPatient.patient_number}</p>
                </div>
                <Button size="sm" variant="ghost" type="button"
                  onClick={() => { setSelectedPatient(null); setValue('patient_id', '') }}>
                  Change
                </Button>
              </div>
            ) : (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  className="pl-9"
                  placeholder="Search patient by name or phone…"
                  value={patientSearch}
                  onChange={e => { setPatientSearch(e.target.value); setShowPatientDropdown(true) }}
                  onFocus={() => setShowPatientDropdown(true)}
                />
                {showPatientDropdown && patientResults && patientResults.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 rounded-lg border bg-white shadow-lg overflow-hidden">
                    {patientResults.map(pt => (
                      <button key={pt.id} type="button"
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors"
                        onClick={() => {
                          setSelectedPatient(pt)
                          setValue('patient_id', pt.id)
                          setPatientSearch('')
                          setShowPatientDropdown(false)
                        }}>
                        <p className="text-sm font-medium text-slate-800">{pt.full_name}</p>
                        <p className="text-xs text-slate-400">{pt.phone} · {pt.patient_number}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {errors.patient_id && <p className="text-xs text-red-500">{errors.patient_id.message}</p>}

            <div className="text-center">
              <span className="text-xs text-slate-400">Patient not found? </span>
              <Link to="/patients/new" className="text-xs text-teal-600 underline">Add new patient</Link>
            </div>
          </CardContent>
        </Card>

        {/* Date, time, duration */}
        <Card>
          <CardHeader><CardTitle className="text-sm flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-teal-600" /> Date & Time
          </CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Date <span className="text-red-500">*</span></Label>
                <Input type="date" min={format(new Date(), 'yyyy-MM-dd')} {...register('appointment_date')} />
                {errors.appointment_date && <p className="text-xs text-red-500">{errors.appointment_date.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Duration</Label>
                <select {...register('duration_minutes')}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {DURATIONS.map(d => <option key={d} value={d}>{d} minutes</option>)}
                </select>
              </div>
            </div>

            {/* Time slots */}
            <div className="space-y-1.5">
              <Label>Time <span className="text-red-500">*</span></Label>
              <div className="grid grid-cols-5 sm:grid-cols-7 gap-1.5">
                {TIME_SLOTS.map(slot => (
                  <button
                    key={slot} type="button"
                    onClick={() => setValue('start_time', slot)}
                    className={cn(
                      'rounded-lg border py-1.5 text-xs font-medium transition-colors',
                      watchTime === slot
                        ? 'bg-teal-600 border-teal-600 text-white'
                        : 'border-slate-200 text-slate-600 hover:border-teal-400 hover:text-teal-700'
                    )}
                  >
                    {slot}
                  </button>
                ))}
              </div>
              {errors.start_time && <p className="text-xs text-red-500">{errors.start_time.message}</p>}
            </div>

            {/* Conflict warning */}
            {conflict && (
              <div className="flex items-start gap-2 rounded-lg bg-orange-50 border border-orange-200 p-3">
                <AlertTriangle className="h-4 w-4 text-orange-500 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-orange-800">Time conflict</p>
                  <p className="text-orange-700 text-xs mt-0.5">
                    {(conflict.patients as any)?.full_name ?? 'Another patient'} is booked from{' '}
                    {conflict.start_time.slice(0,5)} – {conflict.end_time.slice(0,5)}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Doctor & treatment */}
        <Card>
          <CardHeader><CardTitle className="text-sm">Details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Assign Doctor</Label>
              <select {...register('doctor_id')}
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Unassigned</option>
                {(doctors ?? []).map(d => (
                  <option key={d.id} value={d.id}>{d.full_name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Treatment Type</Label>
              <select {...register('treatment_type')}
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Select type</option>
                {TREATMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>Notes</Label>
              <textarea {...register('notes')} rows={3} placeholder="Any special instructions or notes…"
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
            </div>
          </CardContent>
        </Card>

        {serverError && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
            {serverError}
          </div>
        )}

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate('/appointments')}>Cancel</Button>
          <Button type="submit" disabled={saving || !!conflict}>
            {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Booking…</> : 'Book Appointment'}
          </Button>
        </div>
      </form>
    </div>
  )
}

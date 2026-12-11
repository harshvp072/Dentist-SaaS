import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CalendarDays, Loader2, CheckCircle2 } from 'lucide-react'
import { format, addMinutes, parse } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const schema = z.object({
  appointment_date:  z.string().min(1, 'Select a date'),
  start_time:        z.string().min(1, 'Select a time'),
  treatment_type:    z.string().optional(),
  notes:             z.string().optional(),
})
type FormData = z.infer<typeof schema>

const TREATMENT_TYPES = [
  'Consultation', 'Dental Cleaning', 'Root Canal Treatment', 'Dental Filling',
  'Tooth Extraction', 'Teeth Whitening', 'Crown / Bridge', 'Braces / Orthodontics',
  'Dental Implant', 'Gum Treatment', 'X-Ray', 'Other',
]

const TIME_SLOTS = Array.from({ length: 22 }, (_, i) => {
  const totalMins = 9 * 60 + i * 30
  const h = Math.floor(totalMins / 60)
  const m = totalMins % 60
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`
})

export function PatientBookPage() {
  const { patientRecord } = useAuth()
  const navigate = useNavigate()
  const [saving, setSaving]   = useState(false)
  const [booked, setBooked]   = useState(false)
  const [error, setError]     = useState('')

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { appointment_date: format(new Date(), 'yyyy-MM-dd') },
  })

  const watchTime = watch('start_time')

  async function onSubmit(data: FormData) {
    if (!patientRecord) return
    setSaving(true); setError('')
    try {
      const end = format(addMinutes(parse(data.start_time, 'HH:mm', new Date()), 30), 'HH:mm')
      const { error: err } = await (supabase.from('appointments') as any).insert({
        clinic_id:        patientRecord.clinic_id,
        patient_id:       patientRecord.id,
        appointment_date: data.appointment_date,
        start_time:       data.start_time,
        end_time:         end,
        duration_minutes: 30,
        treatment_type:   data.treatment_type || null,
        notes:            data.notes || null,
        status:           'scheduled',
      })
      if (err) throw err
      setBooked(true)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to book appointment')
    } finally {
      setSaving(false)
    }
  }

  if (booked) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center animate-fade-in">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-teal-100 mb-5">
          <CheckCircle2 className="h-10 w-10 text-teal-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">Appointment Booked!</h2>
        <p className="text-slate-500 mt-2 max-w-xs">
          Your appointment has been scheduled. The clinic will confirm it shortly.
        </p>
        <Button className="mt-6" onClick={() => navigate('/patient/appointments')}>
          View My Appointments
        </Button>
      </div>
    )
  }

  return (
    <div className="max-w-lg mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Book Appointment</h1>
        <p className="text-sm text-slate-500 mt-0.5">Choose a date and time that works for you</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Card>
          <CardHeader><CardTitle className="text-sm flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-teal-600" /> Date & Time
          </CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Date <span className="text-red-500">*</span></Label>
              <Input type="date" min={format(new Date(), 'yyyy-MM-dd')} {...register('appointment_date')} />
              {errors.appointment_date && <p className="text-xs text-red-500">{errors.appointment_date.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Preferred Time <span className="text-red-500">*</span></Label>
              <div className="grid grid-cols-5 gap-1.5">
                {TIME_SLOTS.map(slot => (
                  <button key={slot} type="button" onClick={() => setValue('start_time', slot)}
                    className={cn(
                      'rounded-lg border py-1.5 text-xs font-medium transition-colors',
                      watchTime === slot
                        ? 'bg-teal-600 border-teal-600 text-white'
                        : 'border-slate-200 text-slate-600 hover:border-teal-300 hover:text-teal-700'
                    )}>
                    {slot}
                  </button>
                ))}
              </div>
              {errors.start_time && <p className="text-xs text-red-500">{errors.start_time.message}</p>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 space-y-4">
            <div className="space-y-1.5">
              <Label>Treatment Type</Label>
              <select {...register('treatment_type')}
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Select (optional)</option>
                {TREATMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Additional Notes</Label>
              <textarea {...register('notes')} rows={3}
                placeholder="Any concerns or special requests for the dentist…"
                className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
            </div>
          </CardContent>
        </Card>

        {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</div>}

        <Button type="submit" className="w-full" size="lg" disabled={saving}>
          {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Booking…</> : 'Confirm Appointment'}
        </Button>
      </form>
    </div>
  )
}

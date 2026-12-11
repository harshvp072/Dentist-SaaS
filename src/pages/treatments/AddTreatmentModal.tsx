import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import { X, Search, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const schema = z.object({
  patient_id:     z.string().min(1, 'Select a patient'),
  treatment_name: z.string().min(2, 'Treatment name required'),
  category:       z.string().optional(),
  tooth_number:   z.string().optional(),
  status:         z.enum(['recommended', 'planned', 'in_progress', 'completed', 'cancelled']),
  estimated_cost: z.coerce.number().min(0).optional(),
  actual_cost:    z.coerce.number().min(0).optional(),
  treatment_date: z.string().optional(),
  notes:          z.string().optional(),
})
type FormData = z.infer<typeof schema>

interface PatientOption { id: string; full_name: string; phone: string }

const TREATMENTS = [
  'Dental Cleaning', 'Root Canal Treatment', 'Dental Filling', 'Tooth Extraction',
  'Dental Implant', 'Braces / Orthodontics', 'Teeth Whitening', 'Crown', 'Bridge',
  'Dentures', 'Gum Treatment (Scaling)', 'Fluoride Treatment', 'Consultation', 'X-Ray', 'Other',
]

const TEETH = Array.from({ length: 32 }, (_, i) => String(i + 1))

export function AddTreatmentModal({ onClose }: { onClose: () => void }) {
  const { clinic } = useAuth()
  const [patientSearch, setPatientSearch] = useState('')
  const [selectedPatient, setSelectedPatient] = useState<PatientOption | null>(null)
  const [showDrop, setShowDrop]   = useState(false)
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState('')

  const { register, handleSubmit, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { status: 'recommended' },
  })

  const { data: patients } = useQuery({
    queryKey: ['patient-search-tr', patientSearch, clinic?.id],
    enabled: patientSearch.length >= 2 && !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase.from('patients')
        .select('id,full_name,phone').eq('clinic_id', clinic!.id)
        .or(`full_name.ilike.%${patientSearch}%,phone.ilike.%${patientSearch}%`).limit(5)
      return (data ?? []) as PatientOption[]
    },
  })

  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setError('')
    try {
      const { error: err } = await (supabase.from('treatments') as any).insert({
        clinic_id:      clinic.id,
        patient_id:     data.patient_id,
        treatment_name: data.treatment_name,
        category:       data.category || null,
        tooth_number:   data.tooth_number || null,
        status:         data.status,
        estimated_cost: data.estimated_cost ?? null,
        actual_cost:    data.actual_cost ?? null,
        treatment_date: data.treatment_date || null,
        notes:          data.notes || null,
      })
      if (err) throw err
      onClose()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b">
          <h2 className="text-lg font-semibold text-slate-900">Add Treatment</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-5 space-y-4">

          {/* Patient */}
          <div className="space-y-1.5">
            <Label>Patient <span className="text-red-500">*</span></Label>
            {selectedPatient ? (
              <div className="flex items-center justify-between rounded-lg border bg-teal-50 border-teal-200 px-3 py-2">
                <p className="text-sm font-medium text-teal-900">{selectedPatient.full_name}</p>
                <button type="button" onClick={() => { setSelectedPatient(null); setValue('patient_id', '') }}
                  className="text-xs text-teal-600 underline">Change</button>
              </div>
            ) : (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input className="pl-9" placeholder="Search patient…"
                  value={patientSearch}
                  onChange={e => { setPatientSearch(e.target.value); setShowDrop(true) }}
                  onFocus={() => setShowDrop(true)} />
                {showDrop && patients && patients.length > 0 && (
                  <div className="absolute z-20 w-full mt-1 rounded-lg border bg-white shadow-lg">
                    {patients.map(p => (
                      <button key={p.id} type="button"
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm"
                        onClick={() => { setSelectedPatient(p); setValue('patient_id', p.id); setPatientSearch(''); setShowDrop(false) }}>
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

          {/* Treatment name */}
          <div className="space-y-1.5">
            <Label>Treatment <span className="text-red-500">*</span></Label>
            <select {...register('treatment_name')}
              className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="">Select treatment</option>
              {TREATMENTS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            {errors.treatment_name && <p className="text-xs text-red-500">{errors.treatment_name.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Tooth number */}
            <div className="space-y-1.5">
              <Label>Tooth Number</Label>
              <select {...register('tooth_number')}
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">N/A</option>
                {TEETH.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            {/* Status */}
            <div className="space-y-1.5">
              <Label>Status</Label>
              <select {...register('status')}
                className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="recommended">Recommended</option>
                <option value="planned">Planned</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Estimated Cost (₹)</Label>
              <Input type="number" min={0} placeholder="0" {...register('estimated_cost')} />
            </div>
            <div className="space-y-1.5">
              <Label>Actual Cost (₹)</Label>
              <Input type="number" min={0} placeholder="0" {...register('actual_cost')} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Treatment Date</Label>
            <Input type="date" {...register('treatment_date')} />
          </div>

          <div className="space-y-1.5">
            <Label>Notes</Label>
            <textarea {...register('notes')} rows={2}
              placeholder="Clinical notes…"
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
          </div>

          {error && <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded p-2">{error}</p>}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save Treatment'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

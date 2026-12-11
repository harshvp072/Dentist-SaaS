import { useState } from 'react'
import { useForm, useFieldArray } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery } from '@tanstack/react-query'
import { X, Search, Plus, Trash2, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const itemSchema = z.object({
  medicine_name: z.string().min(1, 'Required'),
  dosage:        z.string().optional(),
  frequency:     z.string().optional(),
  duration:      z.string().optional(),
  instructions:  z.string().optional(),
})
const schema = z.object({
  patient_id:        z.string().min(1, 'Select a patient'),
  prescription_date: z.string().min(1),
  diagnosis:         z.string().optional(),
  notes:             z.string().optional(),
  items:             z.array(itemSchema).min(1, 'Add at least one medicine'),
})
type FormData = z.infer<typeof schema>
interface PatientOption { id: string; full_name: string; phone: string }

const FREQUENCIES = ['Once daily', 'Twice daily', 'Three times daily', 'Four times daily',
  'Every 8 hours', 'Every 6 hours', 'As needed', 'Before food', 'After food']
const DURATIONS = ['1 day', '3 days', '5 days', '7 days', '10 days', '14 days', '1 month', 'As directed']

export function AddPrescriptionModal({ onClose }: { onClose: () => void }) {
  const { clinic } = useAuth()
  const [patientSearch, setPatientSearch] = useState('')
  const [selectedPatient, setSelectedPatient] = useState<PatientOption | null>(null)
  const [showDrop, setShowDrop]   = useState(false)
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState('')

  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      prescription_date: format(new Date(), 'yyyy-MM-dd'),
      items: [{ medicine_name: '', dosage: '', frequency: 'Twice daily', duration: '5 days', instructions: '' }],
    },
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'items' })

  const { data: patients } = useQuery({
    queryKey: ['patient-search-rx', patientSearch, clinic?.id],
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
      const { data: rx, error: rxErr } = await (supabase.from('prescriptions') as any)
        .insert({
          clinic_id:         clinic.id,
          patient_id:        data.patient_id,
          prescription_date: data.prescription_date,
          diagnosis:         data.diagnosis || null,
          notes:             data.notes || null,
          is_active:         true,
        }).select('id').single()
      if (rxErr) throw rxErr

      const items = data.items.map(it => ({
        prescription_id: rx.id,
        clinic_id:       clinic.id,
        medicine_name:   it.medicine_name,
        dosage:          it.dosage || null,
        frequency:       it.frequency || null,
        duration:        it.duration || null,
        instructions:    it.instructions || null,
      }))
      const { error: itErr } = await (supabase.from('prescription_items') as any).insert(items)
      if (itErr) throw itErr
      onClose()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white z-10">
          <h2 className="text-lg font-semibold">New Prescription</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-5 space-y-5">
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
                <Input className="pl-9" placeholder="Search patient…" value={patientSearch}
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

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input type="date" {...register('prescription_date')} />
            </div>
            <div className="space-y-1.5">
              <Label>Diagnosis</Label>
              <Input placeholder="e.g. Pulpitis, Gingivitis…" {...register('diagnosis')} />
            </div>
          </div>

          {/* Medicines */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Medicines <span className="text-red-500">*</span></Label>
              <Button type="button" size="sm" variant="outline"
                onClick={() => append({ medicine_name: '', dosage: '', frequency: 'Twice daily', duration: '5 days', instructions: '' })}>
                <Plus className="h-3.5 w-3.5" /> Add Medicine
              </Button>
            </div>

            {fields.map((field, idx) => (
              <div key={field.id} className="rounded-xl border p-4 space-y-3 bg-slate-50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Medicine {idx + 1}</span>
                  {fields.length > 1 && (
                    <button type="button" onClick={() => remove(idx)}
                      className="text-slate-400 hover:text-red-500 transition-colors">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1">
                    <Input placeholder="Medicine name *" {...register(`items.${idx}.medicine_name`)} />
                    {errors.items?.[idx]?.medicine_name && (
                      <p className="text-xs text-red-500">{errors.items[idx]?.medicine_name?.message}</p>
                    )}
                  </div>
                  <Input placeholder="Dosage (e.g. 500mg)" {...register(`items.${idx}.dosage`)} />
                  <select {...register(`items.${idx}.frequency`)}
                    className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="">Frequency</option>
                    {FREQUENCIES.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <select {...register(`items.${idx}.duration`)}
                    className="flex h-10 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <option value="">Duration</option>
                    {DURATIONS.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                  <Input placeholder="Instructions (e.g. After food)" {...register(`items.${idx}.instructions`)} />
                </div>
              </div>
            ))}
            {errors.items?.root && <p className="text-xs text-red-500">{errors.items.root.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Notes</Label>
            <textarea {...register('notes')} rows={2} placeholder="Additional notes…"
              className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
          </div>

          {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded p-2">{error}</p>}

          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save Prescription'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

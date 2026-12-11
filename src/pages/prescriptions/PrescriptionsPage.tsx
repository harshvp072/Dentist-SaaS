import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, FileText, Search, Download, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate } from '@/lib/utils'
import { printPrescription } from '@/lib/printPrescription'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { AddPrescriptionModal } from './AddPrescriptionModal'

type PrescriptionRow = {
  id: string
  prescription_date: string
  diagnosis: string | null
  notes: string | null
  doctor_id: string | null
  patients: { full_name: string; phone: string } | null
  prescription_items: Array<{
    id: string
    medicine_name: string
    dosage: string | null
    frequency: string | null
    duration: string | null
    instructions: string | null
  }>
}

export function PrescriptionsPage() {
  const { clinic, profile } = useAuth()
  const [search, setSearch]     = useState('')
  const [showAdd, setShowAdd]   = useState(false)
  const [printing, setPrinting] = useState<string | null>(null)
  const qc = useQueryClient()

  const { data: prescriptions, isLoading } = useQuery({
    queryKey: ['prescriptions', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('prescriptions')
        .select('*, patients(full_name, phone), prescription_items(*)')
        .eq('clinic_id', clinic!.id)
        .eq('is_active', true)
        .order('prescription_date', { ascending: false })
        .limit(50)
      if (error) throw error
      return (data ?? []) as PrescriptionRow[]
    },
  })

  const filtered = (prescriptions ?? []).filter(p =>
    !search || p.patients?.full_name.toLowerCase().includes(search.toLowerCase())
  )

  async function handlePrint(rx: PrescriptionRow) {
    if (!clinic) return
    setPrinting(rx.id)
    try {
      // Fetch doctor name if doctor_id exists
      let doctorName = profile?.full_name ?? null
      if (rx.doctor_id && rx.doctor_id !== profile?.id) {
        const { data: doc } = await supabase
          .from('profiles').select('full_name').eq('id', rx.doctor_id).maybeSingle()
        doctorName = (doc as { full_name: string | null } | null)?.full_name ?? doctorName
      }

      printPrescription({
        prescription: {
          prescription_date: rx.prescription_date,
          diagnosis:         rx.diagnosis,
          notes:             rx.notes,
        },
        patient: {
          full_name: rx.patients?.full_name ?? 'Unknown',
          phone:     rx.patients?.phone ?? '',
        },
        clinic: {
          name:                clinic.name,
          address:             clinic.address,
          city:                clinic.city,
          phone:               clinic.phone,
          registration_number: clinic.registration_number,
        },
        doctor: { full_name: doctorName },
        items:  rx.prescription_items,
      })
    } finally {
      setPrinting(null)
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Prescriptions</h1>
          <p className="text-sm text-slate-500 mt-0.5">{filtered.length} records</p>
        </div>
        <Button onClick={() => setShowAdd(true)}>
          <Plus className="h-4 w-4" /> New Prescription
        </Button>
      </div>

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input className="pl-9" placeholder="Search by patient name…"
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <FileText className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No prescriptions yet</p>
              <Button className="mt-4" onClick={() => setShowAdd(true)}>Create Prescription</Button>
            </div>
          ) : (
            <div className="divide-y">
              {filtered.map(rx => (
                <div key={rx.id} className="px-5 py-4 hover:bg-slate-50 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-slate-900">{rx.patients?.full_name ?? 'Unknown'}</p>
                        <span className="text-xs text-slate-400">{formatDate(rx.prescription_date)}</span>
                      </div>
                      {rx.diagnosis && <p className="text-sm text-slate-500 mt-0.5">{rx.diagnosis}</p>}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {rx.prescription_items.slice(0, 4).map(item => (
                          <span key={item.id} className="text-xs bg-teal-50 text-teal-700 border border-teal-100 px-2 py-0.5 rounded-full">
                            {item.medicine_name}
                            {item.dosage    ? ` ${item.dosage}`    : ''}
                            {item.frequency ? ` · ${item.frequency}` : ''}
                          </span>
                        ))}
                        {rx.prescription_items.length > 4 && (
                          <span className="text-xs text-slate-400">+{rx.prescription_items.length - 4} more</span>
                        )}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Print / Save as PDF"
                      disabled={printing === rx.id}
                      onClick={() => handlePrint(rx)}
                    >
                      {printing === rx.id
                        ? <Loader2 className="h-4 w-4 animate-spin" />
                        : <Download className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {showAdd && (
        <AddPrescriptionModal onClose={() => { setShowAdd(false); qc.invalidateQueries({ queryKey: ['prescriptions'] }) }} />
      )}
    </div>
  )
}

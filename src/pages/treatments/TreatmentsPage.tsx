import { useState } from 'react'
// unused imports removed
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Stethoscope } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatINR, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { AddTreatmentModal } from './AddTreatmentModal'

const STATUS_CONFIG: Record<string, { label: string; variant: any; color: string }> = {
  recommended: { label: 'Recommended', variant: 'warning',     color: 'border-l-yellow-400' },
  planned:     { label: 'Planned',     variant: 'info',        color: 'border-l-blue-400'   },
  in_progress: { label: 'In Progress', variant: 'default',     color: 'border-l-teal-500'   },
  completed:   { label: 'Completed',   variant: 'success',     color: 'border-l-green-400'  },
  cancelled:   { label: 'Cancelled',   variant: 'destructive', color: 'border-l-red-300'    },
}

// CATEGORIES used in AddTreatmentModal

export function TreatmentsPage() {
  const { clinic } = useAuth()
  const [search, setSearch]     = useState('')
  const [status, setStatus]     = useState('all')
  const [showAdd, setShowAdd]   = useState(false)
  const qc = useQueryClient()

  const { data: treatments, isLoading } = useQuery({
    queryKey: ['treatments', clinic?.id, status],
    enabled: !!clinic?.id,
    queryFn: async () => {
      let q = supabase
        .from('treatments')
        .select('*, patients(full_name, phone)')
        .eq('clinic_id', clinic!.id)
        .order('created_at', { ascending: false })
        .limit(100)
      if (status !== 'all') q = q.eq('status', status)
      const { data, error } = await q
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; treatment_name: string; category: string | null
        tooth_number: string | null; status: string
        estimated_cost: number | null; actual_cost: number | null
        treatment_date: string | null; created_at: string
        patients: { full_name: string; phone: string } | null
      }>
    },
  })

  // Revenue summary
  const { data: summary } = useQuery({
    queryKey: ['treatment-summary', clinic?.id],
    enabled: !!clinic?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from('treatments').select('status, actual_cost, estimated_cost')
        .eq('clinic_id', clinic!.id)
      const rows = (data ?? []) as Array<{ status: string; actual_cost: number | null; estimated_cost: number | null }>
      return {
        total:       rows.length,
        completed:   rows.filter(r => r.status === 'completed').length,
        recommended: rows.filter(r => r.status === 'recommended').length,
        revenue:     rows.filter(r => r.status === 'completed').reduce((s, r) => s + (r.actual_cost ?? 0), 0),
        pipeline:    rows.filter(r => r.status !== 'completed' && r.status !== 'cancelled').reduce((s, r) => s + (r.estimated_cost ?? 0), 0),
      }
    },
  })

  const filtered = (treatments ?? []).filter(t =>
    !search ||
    t.treatment_name.toLowerCase().includes(search.toLowerCase()) ||
    t.patients?.full_name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Treatments</h1>
          <p className="text-sm text-slate-500 mt-0.5">{filtered.length} records</p>
        </div>
        <Button onClick={() => setShowAdd(true)}>
          <Plus className="h-4 w-4" /> Add Treatment
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Total', value: summary?.total ?? 0, color: 'text-slate-700' },
          { label: 'Completed', value: summary?.completed ?? 0, color: 'text-green-600' },
          { label: 'Recommended', value: summary?.recommended ?? 0, color: 'text-yellow-600' },
          { label: 'Revenue', value: formatINR(summary?.revenue ?? 0), color: 'text-teal-600' },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="p-4">
              <p className="text-xs text-slate-400">{s.label}</p>
              <p className={`text-xl font-bold mt-0.5 ${s.color}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Search treatment or patient…"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-1 p-0.5 rounded-lg border bg-white flex-wrap">
          {['all', 'recommended', 'planned', 'in_progress', 'completed', 'cancelled'].map(s => (
            <button key={s} onClick={() => setStatus(s)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors capitalize ${
                status === s ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-800'
              }`}>
              {s === 'all' ? 'All' : s.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <Stethoscope className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No treatments found</p>
              <Button className="mt-4" onClick={() => setShowAdd(true)}>Add Treatment</Button>
            </div>
          ) : (
            <div className="divide-y">
              {filtered.map(t => {
                const sc = STATUS_CONFIG[t.status] ?? STATUS_CONFIG.recommended
                return (
                  <div key={t.id} className={`flex items-center gap-4 px-5 py-3.5 border-l-4 hover:bg-slate-50 transition-colors ${sc.color}`}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-slate-900">{t.treatment_name}</p>
                        {t.tooth_number && (
                          <span className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                            Tooth {t.tooth_number}
                          </span>
                        )}
                        {t.category && <span className="text-xs text-slate-400">{t.category}</span>}
                      </div>
                      <p className="text-sm text-slate-500 mt-0.5">
                        {t.patients?.full_name ?? 'Unknown patient'}
                        {t.treatment_date ? ` · ${formatDate(t.treatment_date)}` : ''}
                      </p>
                    </div>
                    <div className="text-right hidden sm:block">
                      {t.actual_cost != null
                        ? <p className="font-semibold text-slate-800">{formatINR(t.actual_cost)}</p>
                        : t.estimated_cost != null
                        ? <p className="text-slate-400 text-sm">Est. {formatINR(t.estimated_cost)}</p>
                        : null}
                    </div>
                    <Badge variant={sc.variant}>{sc.label}</Badge>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {showAdd && <AddTreatmentModal onClose={() => { setShowAdd(false); qc.invalidateQueries({ queryKey: ['treatments'] }) }} />}
    </div>
  )
}

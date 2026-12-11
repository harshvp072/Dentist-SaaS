import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CalendarDays, Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'

const STATUS_CONFIG: Record<string, { label: string; variant: any; color: string }> = {
  scheduled:   { label: 'Scheduled',   variant: 'info',        color: 'border-l-blue-400' },
  confirmed:   { label: 'Confirmed',   variant: 'success',     color: 'border-l-green-400' },
  arrived:     { label: 'Arrived',     variant: 'warning',     color: 'border-l-yellow-400' },
  in_progress: { label: 'In Progress', variant: 'default',     color: 'border-l-teal-500' },
  completed:   { label: 'Completed',   variant: 'success',     color: 'border-l-green-500' },
  cancelled:   { label: 'Cancelled',   variant: 'destructive', color: 'border-l-red-400' },
  no_show:     { label: 'No Show',     variant: 'secondary',   color: 'border-l-slate-400' },
}

export function PatientAppointmentsPage() {
  const { patientRecord } = useAuth()

  const { data: appointments, isLoading } = useQuery({
    queryKey: ['patient-portal-appointments', patientRecord?.id],
    enabled: !!patientRecord?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .eq('patient_id', patientRecord!.id)
        .order('appointment_date', { ascending: false })
        .limit(30)
      if (error) throw error
      return (data ?? []) as Array<{
        id: string; appointment_date: string; start_time: string; end_time: string
        treatment_type: string | null; status: string; notes: string | null
      }>
    },
  })

  const upcoming = (appointments ?? []).filter(a =>
    ['scheduled','confirmed','arrived'].includes(a.status) &&
    a.appointment_date >= new Date().toISOString().slice(0, 10)
  )
  const past = (appointments ?? []).filter(a => !upcoming.includes(a))

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Appointments</h1>
          <p className="text-sm text-slate-500 mt-0.5">{appointments?.length ?? 0} total</p>
        </div>
        <Button asChild>
          <Link to="/patient/book"><Plus className="h-4 w-4" /> Book Appointment</Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">{Array.from({length:3}).map((_,i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}</div>
      ) : appointments?.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-16 text-slate-400">
            <CalendarDays className="h-12 w-12 mb-3 opacity-30" />
            <p className="font-medium">No appointments yet</p>
            <Button className="mt-4" asChild>
              <Link to="/patient/book">Book Your First Appointment</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {upcoming.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">Upcoming</h2>
              <div className="space-y-2">
                {upcoming.map(appt => {
                  const sc = STATUS_CONFIG[appt.status] ?? STATUS_CONFIG.scheduled
                  return (
                    <div key={appt.id} className={`flex items-center gap-4 bg-white rounded-xl border-l-4 shadow-sm px-5 py-4 ${sc.color}`}>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 shrink-0">
                        <CalendarDays className="h-5 w-5 text-teal-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-slate-900">{formatDate(appt.appointment_date)}</p>
                        <p className="text-sm text-slate-500">
                          {appt.start_time?.slice(0,5)} · {appt.treatment_type ?? 'Consultation'}
                        </p>
                      </div>
                      <Badge variant={sc.variant}>{sc.label}</Badge>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {past.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">Past</h2>
              <Card>
                <CardContent className="p-0">
                  <div className="divide-y">
                    {past.map(appt => {
                      const sc = STATUS_CONFIG[appt.status] ?? STATUS_CONFIG.scheduled
                      return (
                        <div key={appt.id} className={`flex items-center gap-4 px-5 py-3 border-l-4 ${sc.color}`}>
                          <div className="flex-1">
                            <p className="text-sm font-medium text-slate-800">{formatDate(appt.appointment_date)}</p>
                            <p className="text-xs text-slate-400">{appt.treatment_type ?? 'Consultation'}</p>
                          </div>
                          <Badge variant={sc.variant}>{sc.label}</Badge>
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  )
}

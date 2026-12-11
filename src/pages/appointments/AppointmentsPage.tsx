import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Plus, ChevronLeft, ChevronRight } from 'lucide-react'
import { format, addDays, subDays, startOfWeek, endOfWeek, eachDayOfInterval } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const statusConfig: Record<string, { label: string; variant: any; color: string }> = {
  scheduled:   { label: 'Scheduled',   variant: 'info',        color: 'border-l-blue-400' },
  confirmed:   { label: 'Confirmed',   variant: 'success',     color: 'border-l-green-400' },
  arrived:     { label: 'Arrived',     variant: 'warning',     color: 'border-l-yellow-400' },
  in_progress: { label: 'In Progress', variant: 'default',     color: 'border-l-teal-500' },
  completed:   { label: 'Completed',   variant: 'success',     color: 'border-l-green-500' },
  cancelled:   { label: 'Cancelled',   variant: 'destructive', color: 'border-l-red-400' },
  no_show:     { label: 'No Show',     variant: 'secondary',   color: 'border-l-slate-400' },
}

export function AppointmentsPage() {
  const { clinic } = useAuth()
  const [viewDate, setViewDate] = useState(new Date())
  const [view, setView] = useState<'day' | 'week'>('day')

  const dateStr = format(viewDate, 'yyyy-MM-dd')

  const weekStart = format(startOfWeek(viewDate, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const weekEnd   = format(endOfWeek(viewDate, { weekStartsOn: 1 }),   'yyyy-MM-dd')

  const { data: appointments, isLoading } = useQuery({
    queryKey: ['appointments', clinic?.id, view === 'day' ? dateStr : weekStart],
    enabled: !!clinic?.id,
    queryFn: async () => {
      let query = supabase
        .from('appointments')
        .select(`*, patients(full_name, phone)`)
        .eq('clinic_id', clinic!.id)
        .order('start_time')

      if (view === 'day') {
        query = query.eq('appointment_date', dateStr)
      } else {
        query = query.gte('appointment_date', weekStart).lte('appointment_date', weekEnd)
      }

      const { data, error } = await query
      if (error) throw error
      return (data ?? []) as Array<{
        id: string
        appointment_date: string
        start_time: string
        end_time: string
        duration_minutes: number
        treatment_type: string | null
        status: string
        patients: { full_name: string; phone: string } | null
      }>
    },
  })

  const weekDays = eachDayOfInterval({
    start: startOfWeek(viewDate, { weekStartsOn: 1 }),
    end: endOfWeek(viewDate, { weekStartsOn: 1 }),
  })

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Appointments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {view === 'day'
              ? format(viewDate, 'EEEE, d MMMM yyyy')
              : `${format(weekDays[0], 'd MMM')} – ${format(weekDays[6], 'd MMM yyyy')}`}
          </p>
        </div>
        <Button asChild>
          <Link to="/appointments/new"><Plus className="h-4 w-4" />Book Appointment</Link>
        </Button>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 rounded-lg border p-0.5">
          {(['day', 'week'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                'px-4 py-1.5 rounded-md text-sm font-medium transition-colors capitalize',
                view === v ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-800'
              )}
            >
              {v}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setViewDate(d => view === 'day' ? subDays(d, 1) : subDays(d, 7))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setViewDate(new Date())}>Today</Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setViewDate(d => view === 'day' ? addDays(d, 1) : addDays(d, 7))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Week header */}
      {view === 'week' && (
        <div className="grid grid-cols-7 gap-2">
          {weekDays.map((day) => {
            const isToday = format(day, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd')
            const dayAppts = appointments?.filter(a => a.appointment_date === format(day, 'yyyy-MM-dd')) ?? []
            return (
              <button
                key={day.toISOString()}
                onClick={() => { setViewDate(day); setView('day') }}
                className={cn(
                  'rounded-xl p-3 text-center transition-colors hover:bg-slate-50',
                  isToday && 'bg-teal-50 ring-1 ring-teal-200'
                )}
              >
                <p className="text-xs text-slate-400">{format(day, 'EEE')}</p>
                <p className={cn('text-lg font-semibold mt-0.5', isToday ? 'text-teal-700' : 'text-slate-700')}>
                  {format(day, 'd')}
                </p>
                {dayAppts.length > 0 && (
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-teal-600 text-[10px] text-white mt-1">
                    {dayAppts.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* Appointment list */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 text-center text-slate-400">Loading appointments…</div>
          ) : !appointments || appointments.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-slate-400">
              <CalendarDays className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No appointments</p>
              <p className="text-sm mt-1">Book one to get started.</p>
              <Button className="mt-4" asChild>
                <Link to="/appointments/new">Book Appointment</Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y">
              {appointments.map((appt: any) => {
                const sc = statusConfig[appt.status] ?? statusConfig.scheduled
                return (
                  <Link
                    key={appt.id}
                    to={`/appointments/${appt.id}`}
                    className={cn(
                      'flex items-center gap-4 px-5 py-4 border-l-4 hover:bg-slate-50 transition-colors',
                      sc.color
                    )}
                  >
                    <div className="text-center min-w-[52px]">
                      <p className="text-sm font-bold text-slate-800">{appt.start_time?.slice(0, 5)}</p>
                      <p className="text-xs text-slate-400">{appt.duration_minutes}m</p>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-900 truncate">{appt.patients?.full_name}</p>
                      <p className="text-xs text-slate-400 truncate">{appt.treatment_type ?? 'Consultation'}</p>
                    </div>
                    <Badge variant={sc.variant}>{sc.label}</Badge>
                  </Link>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

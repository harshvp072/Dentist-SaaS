import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, CalendarDays, Clock, User, Stethoscope,
  CheckCircle2, XCircle, UserCheck, Loader2,
} from 'lucide-react'
// date-fns format used in payment recording
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'

type ApptStatus = 'scheduled' | 'confirmed' | 'arrived' | 'in_progress' | 'completed' | 'cancelled' | 'no_show'

const STATUS_CONFIG: Record<ApptStatus, { label: string; variant: any; color: string }> = {
  scheduled:   { label: 'Scheduled',   variant: 'info',        color: 'border-blue-300' },
  confirmed:   { label: 'Confirmed',   variant: 'success',     color: 'border-green-300' },
  arrived:     { label: 'Arrived',     variant: 'warning',     color: 'border-yellow-400' },
  in_progress: { label: 'In Progress', variant: 'default',     color: 'border-teal-500' },
  completed:   { label: 'Completed',   variant: 'success',     color: 'border-green-500' },
  cancelled:   { label: 'Cancelled',   variant: 'destructive', color: 'border-red-400' },
  no_show:     { label: 'No Show',     variant: 'secondary',   color: 'border-slate-400' },
}

const TRANSITIONS: Record<ApptStatus, ApptStatus[]> = {
  scheduled:   ['confirmed', 'cancelled'],
  confirmed:   ['arrived', 'cancelled'],
  arrived:     ['in_progress', 'no_show'],
  in_progress: ['completed', 'cancelled'],
  completed:   [],
  cancelled:   [],
  no_show:     [],
}

const ACTION_LABELS: Record<ApptStatus, { label: string; icon: React.ComponentType<any>; variant: any }> = {
  confirmed:   { label: 'Confirm',       icon: CheckCircle2, variant: 'default' },
  arrived:     { label: 'Mark Arrived',  icon: UserCheck,    variant: 'default' },
  in_progress: { label: 'Start',         icon: Stethoscope,  variant: 'default' },
  completed:   { label: 'Complete',      icon: CheckCircle2, variant: 'default' },
  cancelled:   { label: 'Cancel',        icon: XCircle,      variant: 'destructive' },
  no_show:     { label: 'No Show',       icon: XCircle,      variant: 'outline' },
  scheduled:   { label: 'Schedule',      icon: CalendarDays, variant: 'default' },
}

export function AppointmentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { clinic } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [updating, setUpdating] = useState<ApptStatus | null>(null)

  type ApptRow = {
    id: string; appointment_date: string; start_time: string; end_time: string
    duration_minutes: number; treatment_type: string | null; status: ApptStatus
    notes: string | null; created_at: string
    patients: { id: string; full_name: string; phone: string; patient_number: string } | null
    profiles: { full_name: string | null } | null
  }

  const { data: appt, isLoading } = useQuery({
    queryKey: ['appointment', id],
    enabled: !!id && !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('appointments')
        .select('*, patients(id,full_name,phone,patient_number), profiles(full_name)')
        .eq('id', id!).eq('clinic_id', clinic!.id).single()
      if (error) throw error
      return data as unknown as ApptRow
    },
  })

  async function updateStatus(newStatus: ApptStatus) {
    if (!appt) return
    setUpdating(newStatus)
    try {
      await (supabase.from('appointments') as any).update({ status: newStatus }).eq('id', appt.id)
      qc.invalidateQueries({ queryKey: ['appointment', id] })
      qc.invalidateQueries({ queryKey: ['appointments'] })
    } finally {
      setUpdating(null)
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    )
  }

  if (!appt) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400">
        <CalendarDays className="h-14 w-14 mb-3 opacity-30" />
        <p className="text-lg font-medium text-slate-600">Appointment not found</p>
        <Button className="mt-4" variant="outline" onClick={() => navigate('/appointments')}>
          Back to Calendar
        </Button>
      </div>
    )
  }

  const sc = STATUS_CONFIG[appt.status] ?? STATUS_CONFIG.scheduled
  const nextStatuses = TRANSITIONS[appt.status] ?? []

  return (
    <div className="max-w-2xl mx-auto space-y-5 animate-fade-in">
      {/* Back */}
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/appointments"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <span className="text-sm text-slate-500">Appointments</span>
        <span className="text-slate-300">/</span>
        <span className="text-sm font-medium text-slate-700">
          {appt.patients?.full_name}
        </span>
      </div>

      {/* Hero */}
      <Card className={`border-l-4 ${sc.color}`}>
        <CardContent className="p-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant={sc.variant}>{sc.label}</Badge>
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-2">
                {appt.patients?.full_name}
              </h1>
              <p className="text-slate-500 text-sm">{appt.patients?.phone} · {appt.patients?.patient_number}</p>
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link to={`/patients/${appt.patients?.id}`}>
                <User className="h-4 w-4" /> View Patient
              </Link>
            </Button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="flex items-center gap-2 text-sm">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50">
                <CalendarDays className="h-4 w-4 text-teal-600" />
              </div>
              <div>
                <p className="text-xs text-slate-400">Date</p>
                <p className="font-medium text-slate-800">{formatDate(appt.appointment_date)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50">
                <Clock className="h-4 w-4 text-blue-600" />
              </div>
              <div>
                <p className="text-xs text-slate-400">Time</p>
                <p className="font-medium text-slate-800">
                  {appt.start_time?.slice(0,5)} – {appt.end_time?.slice(0,5)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50">
                <Clock className="h-4 w-4 text-purple-600" />
              </div>
              <div>
                <p className="text-xs text-slate-400">Duration</p>
                <p className="font-medium text-slate-800">{appt.duration_minutes} min</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50">
                <Stethoscope className="h-4 w-4 text-orange-600" />
              </div>
              <div>
                <p className="text-xs text-slate-400">Treatment</p>
                <p className="font-medium text-slate-800 truncate">{appt.treatment_type ?? 'Consultation'}</p>
              </div>
            </div>
          </div>

          {appt.notes && (
            <div className="mt-4 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <p className="text-xs text-slate-400 mb-1">Notes</p>
              {appt.notes}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Status actions */}
      {nextStatuses.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Update Status</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {nextStatuses.map(ns => {
              const ac = ACTION_LABELS[ns]
              const Icon = ac.icon
              return (
                <Button
                  key={ns}
                  variant={ac.variant}
                  onClick={() => updateStatus(ns)}
                  disabled={!!updating}
                  size="sm"
                >
                  {updating === ns
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <Icon className="h-4 w-4" />}
                  {ac.label}
                </Button>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Quick actions */}
      <Card>
        <CardHeader><CardTitle className="text-sm">Quick Actions</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link to={`/invoices/new?patient=${appt.patients?.id}`}>
              Create Invoice
            </Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to={`/prescriptions?patient=${appt.patients?.id}`}>
              New Prescription
            </Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to={`/treatments?patient=${appt.patients?.id}`}>
              Add Treatment
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

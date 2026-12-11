import { useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft, Phone, Mail, MapPin, Calendar, User,
  Heart, FileText, Receipt, CalendarDays, Stethoscope,
  Edit2, AlertTriangle, Plus,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { formatDate, formatINR, getInitials } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'

// ── helpers ──────────────────────────────────────────────────────────────────
const apptStatusConfig: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info' }> = {
  scheduled:   { label: 'Scheduled',   variant: 'info' },
  confirmed:   { label: 'Confirmed',   variant: 'success' },
  arrived:     { label: 'Arrived',     variant: 'warning' },
  in_progress: { label: 'In Progress', variant: 'default' },
  completed:   { label: 'Completed',   variant: 'success' },
  cancelled:   { label: 'Cancelled',   variant: 'destructive' },
  no_show:     { label: 'No Show',     variant: 'secondary' },
}

const treatmentStatusConfig: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info' }> = {
  recommended: { label: 'Recommended', variant: 'warning' },
  planned:     { label: 'Planned',     variant: 'info' },
  in_progress: { label: 'In Progress', variant: 'default' },
  completed:   { label: 'Completed',   variant: 'success' },
  cancelled:   { label: 'Cancelled',   variant: 'destructive' },
}

// ── tabs ─────────────────────────────────────────────────────────────────────
type Tab = 'overview' | 'appointments' | 'treatments' | 'invoices'

function InfoRow({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null
  return (
    <div className="flex gap-3 text-sm">
      <span className="w-36 shrink-0 text-slate-400">{label}</span>
      <span className="text-slate-800 font-medium">{value}</span>
    </div>
  )
}

export function PatientProfilePage() {
  const { id } = useParams<{ id: string }>()
  const { clinic } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('overview')

  // ── Patient ────────────────────────────────────────────────────────────────
  type PatientRow = {
    id: string; full_name: string; phone: string; email: string | null;
    gender: string | null; date_of_birth: string | null; blood_group: string | null;
    address: string | null; city: string | null; patient_number: string;
    emergency_contact_name: string | null; emergency_contact_phone: string | null;
    allergies: string | null; medical_history: string | null;
    current_medications: string | null; notes: string | null; created_at: string
  }

  const { data: patient, isLoading } = useQuery({
    queryKey: ['patient', id],
    enabled: !!id && !!clinic?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('patients')
        .select('*')
        .eq('id', id!)
        .eq('clinic_id', clinic!.id)
        .single()
      if (error) throw error
      return data as unknown as PatientRow
    },
  })

  // ── Appointments ───────────────────────────────────────────────────────────
  const { data: appointments } = useQuery({
    queryKey: ['patient-appointments', id],
    enabled: !!id && tab === 'appointments',
    queryFn: async () => {
      const { data } = await supabase
        .from('appointments')
        .select('*')
        .eq('patient_id', id!)
        .eq('clinic_id', clinic!.id)
        .order('appointment_date', { ascending: false })
        .limit(20)
      return (data ?? []) as Array<{
        id: string; appointment_date: string; start_time: string;
        treatment_type: string | null; status: string; notes: string | null
      }>
    },
  })

  // ── Treatments ─────────────────────────────────────────────────────────────
  const { data: treatments } = useQuery({
    queryKey: ['patient-treatments', id],
    enabled: !!id && tab === 'treatments',
    queryFn: async () => {
      const { data } = await supabase
        .from('treatments')
        .select('*')
        .eq('patient_id', id!)
        .eq('clinic_id', clinic!.id)
        .order('created_at', { ascending: false })
        .limit(20)
      return (data ?? []) as Array<{
        id: string; treatment_name: string; category: string | null;
        tooth_number: string | null; status: string;
        estimated_cost: number | null; actual_cost: number | null;
        treatment_date: string | null; notes: string | null
      }>
    },
  })

  // ── Invoices ───────────────────────────────────────────────────────────────
  const { data: invoices } = useQuery({
    queryKey: ['patient-invoices', id],
    enabled: !!id && tab === 'invoices',
    queryFn: async () => {
      const { data } = await supabase
        .from('invoices')
        .select('*')
        .eq('patient_id', id!)
        .eq('clinic_id', clinic!.id)
        .order('invoice_date', { ascending: false })
        .limit(20)
      return (data ?? []) as Array<{
        id: string; invoice_number: string; invoice_date: string;
        total_amount: number; paid_amount: number; balance_amount: number; status: string
      }>
    },
  })

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (!patient) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-400">
        <User className="h-14 w-14 mb-3 opacity-30" />
        <p className="text-lg font-medium text-slate-600">Patient not found</p>
        <Button className="mt-4" variant="outline" onClick={() => navigate('/patients')}>
          Back to Patients
        </Button>
      </div>
    )
  }

  const p = patient

  const tabs: { id: Tab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview',     label: 'Overview',     icon: User },
    { id: 'appointments', label: 'Appointments', icon: CalendarDays },
    { id: 'treatments',   label: 'Treatments',   icon: Stethoscope },
    { id: 'invoices',     label: 'Invoices',     icon: Receipt },
  ]

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-fade-in">

      {/* Back */}
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/patients"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <span className="text-sm text-slate-500">Patients</span>
        <span className="text-sm text-slate-300">/</span>
        <span className="text-sm font-medium text-slate-700">{p.full_name}</span>
      </div>

      {/* Hero card */}
      <Card>
        <CardContent className="p-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16 text-xl">
                <AvatarFallback>{getInitials(p.full_name)}</AvatarFallback>
              </Avatar>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-bold text-slate-900">{p.full_name}</h1>
                  <Badge variant="secondary">{p.patient_number}</Badge>
                  {p.gender && (
                    <Badge variant={p.gender === 'male' ? 'info' : p.gender === 'female' ? 'secondary' : 'outline'} className="capitalize">
                      {p.gender}
                    </Badge>
                  )}
                  {p.blood_group && (
                    <Badge variant="destructive" className="bg-red-100 text-red-700">{p.blood_group}</Badge>
                  )}
                </div>
                <div className="flex items-center gap-4 mt-2 flex-wrap text-sm text-slate-500">
                  <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{p.phone}</span>
                  {p.email && <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{p.email}</span>}
                  {p.city && <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{p.city}</span>}
                  {p.date_of_birth && <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />DOB: {formatDate(p.date_of_birth)}</span>}
                </div>
                <p className="text-xs text-slate-400 mt-1">Registered {formatDate(p.created_at)}</p>
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" asChild>
                <Link to={`/appointments/new?patient=${p.id}`}>
                  <CalendarDays className="h-4 w-4" /> Book Appointment
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to={`/invoices/new?patient=${p.id}`}>
                  <Receipt className="h-4 w-4" /> New Invoice
                </Link>
              </Button>
              <Button size="sm" variant="ghost">
                <Edit2 className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Allergy alert */}
          {p.allergies && (
            <div className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2">
              <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <div className="text-sm">
                <span className="font-semibold text-red-700">Allergies: </span>
                <span className="text-red-600">{p.allergies}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex gap-1 border-b">
        {tabs.map(({ id: tabId, label, icon: Icon }) => (
          <button
            key={tabId}
            onClick={() => setTab(tabId)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === tabId
                ? 'border-teal-600 text-teal-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* ── Overview tab ──────────────────────────────────────────────────────── */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-sm">Personal Details</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <InfoRow label="Full Name"    value={p.full_name} />
              <InfoRow label="Phone"        value={p.phone} />
              <InfoRow label="Email"        value={p.email} />
              <InfoRow label="Date of Birth" value={p.date_of_birth ? formatDate(p.date_of_birth) : null} />
              <InfoRow label="Gender"       value={p.gender} />
              <InfoRow label="Blood Group"  value={p.blood_group} />
              <Separator />
              <InfoRow label="Address"      value={p.address} />
              <InfoRow label="City"         value={p.city} />
              <Separator />
              <InfoRow label="Emergency Contact" value={p.emergency_contact_name} />
              <InfoRow label="Emergency Phone"   value={p.emergency_contact_phone} />
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle className="text-sm flex items-center gap-2">
                <Heart className="h-4 w-4 text-red-500" /> Medical Information
              </CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                {p.allergies && (
                  <div>
                    <p className="text-slate-400 text-xs mb-1">Allergies</p>
                    <p className="text-slate-800">{p.allergies}</p>
                  </div>
                )}
                {p.medical_history && (
                  <div>
                    <p className="text-slate-400 text-xs mb-1">Medical History</p>
                    <p className="text-slate-800">{p.medical_history}</p>
                  </div>
                )}
                {p.current_medications && (
                  <div>
                    <p className="text-slate-400 text-xs mb-1">Current Medications</p>
                    <p className="text-slate-800">{p.current_medications}</p>
                  </div>
                )}
                {!p.allergies && !p.medical_history && !p.current_medications && (
                  <p className="text-slate-400 text-xs">No medical information recorded.</p>
                )}
              </CardContent>
            </Card>

            {p.notes && (
              <Card>
                <CardHeader><CardTitle className="text-sm flex items-center gap-2">
                  <FileText className="h-4 w-4 text-slate-400" /> Clinical Notes
                </CardTitle></CardHeader>
                <CardContent>
                  <p className="text-sm text-slate-700">{p.notes}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* ── Appointments tab ──────────────────────────────────────────────────── */}
      {tab === 'appointments' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Appointment History</CardTitle>
            <Button size="sm" asChild>
              <Link to={`/appointments/new?patient=${p.id}`}>
                <Plus className="h-4 w-4" /> Book
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {!appointments || appointments.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-slate-400">
                <CalendarDays className="h-10 w-10 mb-2 opacity-30" />
                <p className="text-sm">No appointments yet</p>
              </div>
            ) : (
              <div className="divide-y">
                {appointments.map(appt => {
                  const sc = apptStatusConfig[appt.status] ?? apptStatusConfig.scheduled
                  return (
                    <div key={appt.id} className="flex items-center gap-4 px-5 py-3">
                      <div className="text-center min-w-[72px]">
                        <p className="text-sm font-semibold text-slate-800">{formatDate(appt.appointment_date)}</p>
                        <p className="text-xs text-slate-400">{appt.start_time?.slice(0, 5)}</p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800">
                          {appt.treatment_type ?? 'Consultation'}
                        </p>
                        {appt.notes && <p className="text-xs text-slate-400 truncate">{appt.notes}</p>}
                      </div>
                      <Badge variant={sc.variant}>{sc.label}</Badge>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Treatments tab ────────────────────────────────────────────────────── */}
      {tab === 'treatments' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Treatment History</CardTitle>
            <Button size="sm" variant="outline">
              <Plus className="h-4 w-4" /> Add Treatment
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {!treatments || treatments.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-slate-400">
                <Stethoscope className="h-10 w-10 mb-2 opacity-30" />
                <p className="text-sm">No treatments recorded</p>
              </div>
            ) : (
              <div className="divide-y">
                {treatments.map(tr => {
                  const sc = treatmentStatusConfig[tr.status] ?? treatmentStatusConfig.recommended
                  return (
                    <div key={tr.id} className="flex items-center gap-4 px-5 py-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-slate-800">{tr.treatment_name}</p>
                          {tr.tooth_number && (
                            <span className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">Tooth {tr.tooth_number}</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {tr.category}
                          {tr.treatment_date ? ` · ${formatDate(tr.treatment_date)}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        {tr.actual_cost != null
                          ? <p className="text-sm font-semibold text-slate-800">{formatINR(tr.actual_cost)}</p>
                          : tr.estimated_cost != null
                          ? <p className="text-sm text-slate-400">Est. {formatINR(tr.estimated_cost)}</p>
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
      )}

      {/* ── Invoices tab ──────────────────────────────────────────────────────── */}
      {tab === 'invoices' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm">Invoice History</CardTitle>
            <Button size="sm" asChild>
              <Link to={`/invoices/new?patient=${p.id}`}>
                <Plus className="h-4 w-4" /> New Invoice
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {!invoices || invoices.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-slate-400">
                <Receipt className="h-10 w-10 mb-2 opacity-30" />
                <p className="text-sm">No invoices yet</p>
              </div>
            ) : (
              <div className="divide-y">
                {invoices.map(inv => (
                  <div key={inv.id} className="flex items-center gap-4 px-5 py-3">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-800">{inv.invoice_number}</p>
                      <p className="text-xs text-slate-400">{formatDate(inv.invoice_date)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-slate-800">{formatINR(inv.total_amount)}</p>
                      {inv.balance_amount > 0 && (
                        <p className="text-xs text-red-500">Due: {formatINR(inv.balance_amount)}</p>
                      )}
                    </div>
                    <Badge
                      variant={
                        inv.status === 'paid' ? 'success'
                        : inv.status === 'partial' ? 'warning'
                        : inv.status === 'overdue' ? 'destructive'
                        : 'secondary'
                      }
                      className="capitalize"
                    >
                      {inv.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

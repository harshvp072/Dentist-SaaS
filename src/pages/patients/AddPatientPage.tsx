import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowLeft, Loader2, User, Phone, Mail, MapPin,
  Heart, AlertTriangle, FileText, CheckCircle2,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

// ─── Validation schema ────────────────────────────────────────────────────────
const patientSchema = z.object({
  full_name:               z.string().min(2, 'Full name is required'),
  phone:                   z.string().min(10, 'Enter a valid 10-digit phone number'),
  email:                   z.string().email('Enter a valid email').or(z.literal('')).optional(),
  date_of_birth:           z.string().optional(),
  gender:                  z.enum(['male', 'female', 'other']).optional(),
  address:                 z.string().optional(),
  city:                    z.string().optional(),
  blood_group:             z.string().optional(),
  emergency_contact_name:  z.string().optional(),
  emergency_contact_phone: z.string().optional(),
  allergies:               z.string().optional(),
  medical_history:         z.string().optional(),
  current_medications:     z.string().optional(),
  notes:                   z.string().optional(),
})

type PatientForm = z.infer<typeof patientSchema>

// ─── Duplicate check result ───────────────────────────────────────────────────
interface DuplicatePatient {
  id: string
  full_name: string
  phone: string
  patient_number: string
}

// ─── Step tabs ────────────────────────────────────────────────────────────────
const STEPS = [
  { id: 1, label: 'Personal',   icon: User },
  { id: 2, label: 'Medical',    icon: Heart },
  { id: 3, label: 'Notes',      icon: FileText },
]

// ─── Component ────────────────────────────────────────────────────────────────
export function AddPatientPage() {
  const { clinic, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [step, setStep]           = useState(1)
  const [saving, setSaving]       = useState(false)
  const [serverError, setServerError] = useState('')
  const [duplicate, setDuplicate] = useState<DuplicatePatient | null>(null)
  const [checkingDup, setCheckingDup] = useState(false)

  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors },
  } = useForm<PatientForm>({
    resolver: zodResolver(patientSchema),
    // Keep field values when step components unmount
    shouldUnregister: false,
    mode: 'onTouched',
    defaultValues: { city: clinic?.city ?? '' },
  })

  // ── Duplicate detection on phone blur ──────────────────────────────────────
  async function checkDuplicate() {
    const phone = getValues('phone')
    if (!phone || phone.length < 10 || !clinic?.id) return
    setCheckingDup(true)
    setDuplicate(null)
    const { data } = await supabase
      .from('patients')
      .select('id, full_name, phone, patient_number')
      .eq('clinic_id', clinic.id)
      .eq('phone', phone)
      .eq('is_active', true)
      .limit(1)
      .single()
    if (data) setDuplicate(data as DuplicatePatient)
    setCheckingDup(false)
  }

  // ── Generate next patient number ───────────────────────────────────────────
  async function generatePatientNumber(clinicId: string): Promise<string> {
    const { count } = await supabase
      .from('patients')
      .select('*', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
    const next = (count ?? 0) + 1
    return `P-${String(next).padStart(4, '0')}`
  }

  // ── Step navigation ────────────────────────────────────────────────────────
  async function handleNext() {
    let fields: (keyof PatientForm)[] = []
    if (step === 1) fields = ['full_name', 'phone', 'email', 'date_of_birth', 'gender', 'address', 'city']
    const valid = await trigger(fields)
    if (valid) setStep(s => Math.min(s + 1, 3) as 1 | 2 | 3)
  }

  // ── Final submit ───────────────────────────────────────────────────────────
  async function onSubmit(data: PatientForm) {
    if (!clinic?.id) {
      // Attempt a live refresh before giving up
      await refreshProfile()
      // After refresh, clinic state may have updated — but React state
      // won't be reflected in this closure yet, so re-read from Supabase directly
      const { data: { session: live } } = await supabase.auth.getSession()
      if (!live?.user) {
        setServerError('Not logged in. Please sign in again.')
        return
      }
      const { data: memberRow } = await supabase
        .from('clinic_members')
        .select('clinic_id')
        .eq('user_id', live.user.id)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle()
      const clinicId = (memberRow as { clinic_id: string } | null)?.clinic_id
      if (!clinicId) {
        setServerError('Clinic not found. Please go to Settings → Clinic Profile to complete setup.')
        return
      }
      // Got it — proceed with this clinicId directly
      await savePatient(data, clinicId)
      return
    }

    await savePatient(data, clinic.id)
  }

  async function savePatient(data: PatientForm, clinicId: string) {
    // Validate required fields — if somehow on step 3 with empty required fields, go back
    const step1Valid = await trigger(['full_name', 'phone'])
    if (!step1Valid) { setStep(1); return }

    setSaving(true)
    setServerError('')
    try {
      const patient_number = await generatePatientNumber(clinicId)
      const payload = {
        clinic_id:               clinicId,
        patient_number,
        full_name:               data.full_name,
        phone:                   data.phone,
        email:                   data.email || null,
        date_of_birth:           data.date_of_birth || null,
        gender:                  (data.gender || null) as 'male' | 'female' | 'other' | null,
        address:                 data.address || null,
        city:                    data.city || null,
        blood_group:             data.blood_group || null,
        emergency_contact_name:  data.emergency_contact_name || null,
        emergency_contact_phone: data.emergency_contact_phone || null,
        allergies:               data.allergies || null,
        medical_history:         data.medical_history || null,
        current_medications:     data.current_medications || null,
        notes:                   data.notes || null,
        is_active:               true,
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: inserted, error } = await (supabase.from('patients') as any)
        .insert(payload)
        .select('id')
        .single()
      if (error) throw error
      navigate(`/patients/${(inserted as { id: string }).id}`, { replace: true })
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Failed to save patient')
    } finally {
      setSaving(false)
    }
  }

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">

      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/patients"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Add New Patient</h1>
          <p className="text-sm text-slate-500 mt-0.5">Fill in the patient details below</p>
        </div>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2">
        {STEPS.map((s, i) => {
          const Icon = s.icon
          const active   = step === s.id
          const complete = step > s.id
          return (
            <div key={s.id} className="flex items-center gap-2 flex-1">
              <div className={cn(
                'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                active   && 'bg-teal-600 text-white',
                complete && 'bg-teal-100 text-teal-700',
                !active && !complete && 'bg-slate-100 text-slate-400',
              )}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{s.label}</span>
              </div>
              {i < STEPS.length - 1 && (
                <div className={cn('h-0.5 flex-1', step > s.id ? 'bg-teal-400' : 'bg-slate-200')} />
              )}
            </div>
          )
        })}
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit(onSubmit)}>

        {/* ── STEP 1 — Personal details ─────────────────────────────────────── */}
        {step === 1 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="h-4 w-4 text-teal-600" /> Personal Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">

              {/* Name */}
              <div className="space-y-1.5">
                <Label>Full Name <span className="text-red-500">*</span></Label>
                <Input placeholder="Dr. Priya Sharma" {...register('full_name')} />
                {errors.full_name && <p className="text-xs text-red-500">{errors.full_name.message}</p>}
              </div>

              {/* Phone — with duplicate detection */}
              <div className="space-y-1.5">
                <Label>Phone Number <span className="text-red-500">*</span></Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    className="pl-9"
                    placeholder="9876543210"
                    {...register('phone')}
                    onBlur={checkDuplicate}
                  />
                  {checkingDup && (
                    <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-slate-400" />
                  )}
                </div>
                {errors.phone && <p className="text-xs text-red-500">{errors.phone.message}</p>}

                {/* Duplicate warning */}
                {duplicate && (
                  <div className="flex items-start gap-2 rounded-lg bg-yellow-50 border border-yellow-200 p-3 mt-1">
                    <AlertTriangle className="h-4 w-4 text-yellow-600 shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-medium text-yellow-800">Patient may already exist</p>
                      <p className="text-yellow-700 mt-0.5">
                        {duplicate.full_name} · {duplicate.patient_number}
                      </p>
                      <Link
                        to={`/patients/${duplicate.id}`}
                        className="text-teal-600 underline text-xs mt-1 inline-block"
                      >
                        View existing patient →
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <Label>Email <span className="text-slate-400 font-normal">(optional)</span></Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input className="pl-9" type="email" placeholder="patient@email.com" {...register('email')} />
                </div>
                {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
              </div>

              {/* DOB + Gender */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Date of Birth</Label>
                  <Input type="date" {...register('date_of_birth')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Gender</Label>
                  <select
                    {...register('gender')}
                    className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Select gender</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              {/* Blood group */}
              <div className="space-y-1.5">
                <Label>Blood Group</Label>
                <select
                  {...register('blood_group')}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Select blood group</option>
                  {['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(bg => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>

              {/* Address */}
              <div className="space-y-1.5">
                <Label>Address</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <textarea
                    {...register('address')}
                    rows={2}
                    placeholder="House No, Street, Area"
                    className="flex w-full rounded-lg border border-input bg-background pl-9 pr-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                  />
                </div>
              </div>

              {/* City */}
              <div className="space-y-1.5">
                <Label>City</Label>
                <Input placeholder="Faridabad" {...register('city')} />
              </div>

              {/* Emergency contact */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Emergency Contact Name</Label>
                  <Input placeholder="Contact name" {...register('emergency_contact_name')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Emergency Contact Phone</Label>
                  <Input placeholder="9876543210" {...register('emergency_contact_phone')} />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="button" onClick={handleNext}>
                  Continue to Medical Info →
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── STEP 2 — Medical details ──────────────────────────────────────── */}
        {step === 2 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Heart className="h-4 w-4 text-teal-600" /> Medical Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">

              <div className="space-y-1.5">
                <Label>Allergies</Label>
                <textarea
                  {...register('allergies')}
                  rows={2}
                  placeholder="e.g. Penicillin, Latex, Aspirin…"
                  className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Medical History</Label>
                <textarea
                  {...register('medical_history')}
                  rows={3}
                  placeholder="Diabetes, hypertension, heart conditions, previous surgeries…"
                  className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Current Medications</Label>
                <textarea
                  {...register('current_medications')}
                  rows={2}
                  placeholder="Metformin 500mg, Amlodipine 5mg…"
                  className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                />
              </div>

              <div className="rounded-lg bg-blue-50 border border-blue-100 px-4 py-3 text-xs text-blue-700">
                This information is kept strictly confidential and protected by RLS.
                Only authorised clinic staff can access it.
              </div>

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  ← Back
                </Button>
                <Button type="button" onClick={handleNext}>
                  Continue to Notes →
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── STEP 3 — Notes & submit ───────────────────────────────────────── */}
        {step === 3 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 text-teal-600" /> Clinical Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">

              <div className="space-y-1.5">
                <Label>Notes</Label>
                <textarea
                  {...register('notes')}
                  rows={4}
                  placeholder="Any additional notes about this patient — dental anxiety, special requirements, referral source…"
                  className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                />
              </div>

              {/* Summary card */}
              <div className="rounded-xl bg-slate-50 border p-4 space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Summary</p>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                  <span className="text-slate-500">Name</span>
                  <span className="font-medium text-slate-800 truncate">
                    {getValues('full_name') || '—'}
                  </span>
                  <span className="text-slate-500">Phone</span>
                  <span className="font-medium text-slate-800">{getValues('phone') || '—'}</span>
                  <span className="text-slate-500">Gender</span>
                  <span className="capitalize font-medium text-slate-800">{getValues('gender') || '—'}</span>
                  <span className="text-slate-500">City</span>
                  <span className="font-medium text-slate-800">{getValues('city') || '—'}</span>
                </div>
                {duplicate && (
                  <Badge variant="warning" className="mt-1">
                    ⚠ Possible duplicate detected
                  </Badge>
                )}
              </div>

              {serverError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
                  <p className="font-medium">{serverError}</p>
                  {serverError.includes('Clinic not found') && (
                    <button
                      type="button"
                      className="mt-2 text-teal-600 underline text-xs"
                      onClick={async () => {
                        setSaving(true)
                        await refreshProfile()
                        setSaving(false)
                        setServerError('')
                      }}
                    >
                      Click here to retry loading your clinic →
                    </button>
                  )}
                </div>
              )}

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                  ← Back
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
                  ) : (
                    <><CheckCircle2 className="h-4 w-4" /> Save Patient</>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

      </form>
    </div>
  )
}

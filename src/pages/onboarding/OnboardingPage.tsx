import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Stethoscope, Loader2, CheckCircle2, Building2, Clock } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

const schema = z.object({
  clinic_name:  z.string().min(2, 'Clinic name is required'),
  phone:        z.string().min(10, 'Phone is required'),
  address:      z.string().min(5, 'Address is required'),
  city:         z.string().min(2, 'City is required'),
  state:        z.string().min(2, 'State is required'),
  pincode:      z.string().length(6, 'Enter 6-digit PIN code'),
  open_time:    z.string().default('09:00'),
  close_time:   z.string().default('19:00'),
})
type FormData = z.infer<typeof schema>

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
    + '-' + Math.random().toString(36).slice(2, 6)
}

export function OnboardingPage() {
  const { user, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [saving, setSaving]       = useState(false)
  const [serverError, setServerError] = useState('')

  // Pull any data stored during registration
  const stored = (() => {
    try { return JSON.parse(localStorage.getItem('dentflow_onboarding') ?? '{}') }
    catch { return {} }
  })()

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      clinic_name: stored.clinicName ?? '',
      phone:       stored.phone ?? '',
      city:        stored.city ?? 'Faridabad',
      state:       stored.state ?? 'Haryana',
      pincode:     stored.pincode ?? '',
      open_time:   '09:00',
      close_time:  '19:00',
    },
  })

  async function onSubmit(data: FormData) {
    if (!user) return
    setSaving(true); setServerError('')
    try {
      // Ensure the session JWT is active before making authenticated DB calls
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        setServerError('Session expired. Please sign in again.')
        setSaving(false)
        return
      }

      const slug = slugify(data.clinic_name)

      // 1. Create clinic
      const { data: clinic, error: clinicErr } = await (supabase.from('clinics') as any)
        .insert({
          owner_id: user.id,
          name:     data.clinic_name,
          slug,
          phone:    data.phone,
          address:  data.address,
          city:     data.city,
          state:    data.state,
          pincode:  data.pincode,
          working_hours: {
            mon: { open: data.open_time, close: data.close_time },
            tue: { open: data.open_time, close: data.close_time },
            wed: { open: data.open_time, close: data.close_time },
            thu: { open: data.open_time, close: data.close_time },
            fri: { open: data.open_time, close: data.close_time },
            sat: { open: data.open_time, close: data.close_time },
          },
          is_active: true,
        })
        .select('id').single()
      if (clinicErr) throw clinicErr

      // 2. Add owner as clinic_member
      const { error: memberErr } = await (supabase.from('clinic_members') as any).insert({
        clinic_id: clinic.id,
        user_id:   user.id,
        role:      'clinic_owner',
        is_active: true,
      })
      if (memberErr) throw memberErr

      // 3. Create trial subscription
      const { data: plan } = await supabase.from('subscription_plans')
        .select('id').eq('slug', 'starter').single()

      if (plan) {
        const trialEnd = new Date()
        trialEnd.setDate(trialEnd.getDate() + 14)
        await (supabase.from('subscriptions') as any).insert({
          clinic_id:    clinic.id,
          plan_id:      (plan as { id: string }).id,
          status:       'trial',
          trial_ends_at: trialEnd.toISOString(),
        })
      }

      // 4. Create website settings record
      await (supabase.from('clinic_website_settings') as any).insert({
        clinic_id:    clinic.id,
        is_published: false,
      })

      localStorage.removeItem('dentflow_onboarding')
      await refreshProfile()
      navigate('/dashboard', { replace: true })
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Failed to create clinic')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-teal-50 via-white to-slate-50 p-4">
      <div className="w-full max-w-lg">

        {/* Brand */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Stethoscope className="h-5 w-5" />
          </div>
          <span className="text-2xl font-bold text-slate-900">DentFlow</span>
        </div>

        <Card className="shadow-lg border-0">
          <CardHeader className="pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 mb-3">
              <Building2 className="h-5 w-5 text-teal-700" />
            </div>
            <CardTitle className="text-xl">Set up your clinic</CardTitle>
            <CardDescription>
              Almost there! Tell us about your clinic to complete setup.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

              <div className="space-y-1.5">
                <Label>Clinic Name <span className="text-red-500">*</span></Label>
                <Input placeholder="Sharma Dental Care" {...register('clinic_name')} />
                {errors.clinic_name && <p className="text-xs text-red-500">{errors.clinic_name.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label>Phone Number <span className="text-red-500">*</span></Label>
                <Input placeholder="9876543210" {...register('phone')} />
                {errors.phone && <p className="text-xs text-red-500">{errors.phone.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label>Address <span className="text-red-500">*</span></Label>
                <Input placeholder="Shop No. 5, Main Market, Sector 15" {...register('address')} />
                {errors.address && <p className="text-xs text-red-500">{errors.address.message}</p>}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1 space-y-1.5">
                  <Label>City</Label>
                  <Input placeholder="Faridabad" {...register('city')} />
                </div>
                <div className="col-span-1 space-y-1.5">
                  <Label>State</Label>
                  <Input placeholder="Haryana" {...register('state')} />
                </div>
                <div className="col-span-1 space-y-1.5">
                  <Label>PIN Code</Label>
                  <Input placeholder="121001" {...register('pincode')} />
                  {errors.pincode && <p className="text-xs text-red-500">{errors.pincode.message}</p>}
                </div>
              </div>

              {/* Working hours */}
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-slate-400" /> Working Hours
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-xs text-slate-500">Opens at</span>
                    <Input type="time" {...register('open_time')} />
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs text-slate-500">Closes at</span>
                    <Input type="time" {...register('close_time')} />
                  </div>
                </div>
              </div>

              {serverError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
                  {serverError}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={saving}>
                {saving
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> Setting up…</>
                  : <><CheckCircle2 className="h-4 w-4" /> Launch My Clinic</>
                }
              </Button>
            </form>

            <p className="text-center text-xs text-slate-400 mt-4">
              You can update all clinic details later in Settings
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

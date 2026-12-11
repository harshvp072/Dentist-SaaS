import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2, Building2, Clock, CheckCircle2, LogOut } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { useNavigate } from 'react-router-dom'

const schema = z.object({
  name:        z.string().min(2, 'Clinic name is required'),
  phone:       z.string().min(10, 'Phone is required'),
  email:       z.string().email().optional().or(z.literal('')),
  address:     z.string().optional(),
  city:        z.string().optional(),
  state:       z.string().optional(),
  pincode:     z.string().optional(),
  gstin:       z.string().optional(),
  registration_number: z.string().optional(),
  open_time:   z.string().optional(),
  close_time:  z.string().optional(),
})
type FormData = z.infer<typeof schema>

export function ClinicSettingsPage() {
  const { clinic, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const [saving, setSaving]   = useState(false)
  const [saved, setSaved]     = useState(false)
  const [error, setError]     = useState('')

  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  // Populate form when clinic loads
  useEffect(() => {
    if (!clinic) return
    const wh = clinic.working_hours as any
    reset({
      name:        clinic.name ?? '',
      phone:       clinic.phone ?? '',
      email:       clinic.email ?? '',
      address:     clinic.address ?? '',
      city:        clinic.city ?? '',
      state:       clinic.state ?? '',
      pincode:     clinic.pincode ?? '',
      gstin:       clinic.gstin ?? '',
      registration_number: clinic.registration_number ?? '',
      open_time:   wh?.mon?.open ?? '09:00',
      close_time:  wh?.mon?.close ?? '19:00',
    })
  }, [clinic, reset])

  async function onSubmit(data: FormData) {
    if (!clinic?.id) return
    setSaving(true); setError(''); setSaved(false)
    try {
      const workingHours = ['mon','tue','wed','thu','fri','sat'].reduce((acc, d) => ({
        ...acc, [d]: { open: data.open_time, close: data.close_time }
      }), {})

      const { error: err } = await (supabase.from('clinics') as any)
        .update({
          name:    data.name,
          phone:   data.phone,
          email:   data.email || null,
          address: data.address || null,
          city:    data.city || null,
          state:   data.state || null,
          pincode: data.pincode || null,
          gstin:   data.gstin || null,
          registration_number: data.registration_number || null,
          working_hours: workingHours,
        })
        .eq('id', clinic.id)

      if (err) throw err
      await refreshProfile()
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  // ── If no clinic at all, show fix instructions ─────────────────────────────
  if (!clinic) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clinic Profile</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage your clinic details</p>
        </div>

        <Card className="border-orange-200 bg-orange-50">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Building2 className="h-5 w-5 text-orange-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-orange-900">No clinic linked to your account</p>
                <p className="text-sm text-orange-700 mt-1">
                  Your account exists but has no clinic workspace. This usually happens when
                  the browser session expired during setup.
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-white border border-orange-200 p-4 space-y-3">
              <p className="text-sm font-semibold text-slate-800">Fix this in 2 steps:</p>
              <ol className="text-sm text-slate-700 space-y-2 list-decimal list-inside">
                <li>
                  <strong>Clear your session</strong> — open browser Console (F12) and run:
                  <code className="block mt-1 bg-slate-100 px-3 py-1.5 rounded text-xs font-mono">
                    localStorage.clear(); location.reload();
                  </code>
                </li>
                <li>Log in again with your email and password</li>
              </ol>
              <p className="text-xs text-slate-500">
                If the issue persists after re-logging in, sign out below and sign back in.
              </p>
            </div>

            <div className="flex gap-3">
              <Button
                onClick={async () => {
                  await refreshProfile()
                  window.location.reload()
                }}
                variant="outline"
              >
                Retry Loading Clinic
              </Button>
              <Button variant="destructive" onClick={handleSignOut}>
                <LogOut className="h-4 w-4" /> Sign Out &amp; Re-login
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clinic Profile</h1>
          <p className="text-sm text-slate-500 mt-0.5">Manage your clinic information</p>
        </div>
        <Badge variant="success">Active</Badge>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

        {/* Basic info */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Building2 className="h-4 w-4 text-teal-600" /> Clinic Details
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Clinic Name <span className="text-red-500">*</span></Label>
              <Input {...register('name')} />
              {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Phone <span className="text-red-500">*</span></Label>
                <Input {...register('phone')} />
                {errors.phone && <p className="text-xs text-red-500">{errors.phone.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" {...register('email')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input placeholder="Street address" {...register('address')} />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>City</Label>
                <Input {...register('city')} />
              </div>
              <div className="space-y-1.5">
                <Label>State</Label>
                <Input {...register('state')} />
              </div>
              <div className="space-y-1.5">
                <Label>PIN Code</Label>
                <Input {...register('pincode')} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Legal info */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Legal & Tax</CardTitle>
            <CardDescription>Used on invoices and prescriptions</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>GSTIN</Label>
              <Input placeholder="22AAAAA0000A1Z5" {...register('gstin')} />
            </div>
            <div className="space-y-1.5">
              <Label>Dental Council Reg. No.</Label>
              <Input placeholder="DCI/HR/12345" {...register('registration_number')} />
            </div>
          </CardContent>
        </Card>

        {/* Working hours */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Clock className="h-4 w-4 text-teal-600" /> Working Hours
            </CardTitle>
            <CardDescription>Applied to all days Mon–Sat</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Opens at</Label>
              <Input type="time" {...register('open_time')} />
            </div>
            <div className="space-y-1.5">
              <Label>Closes at</Label>
              <Input type="time" {...register('close_time')} />
            </div>
          </CardContent>
        </Card>

        {error && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-3">
          {saved && (
            <span className="flex items-center gap-1.5 text-sm text-teal-600">
              <CheckCircle2 className="h-4 w-4" /> Saved
            </span>
          )}
          <Button type="submit" disabled={saving || !isDirty}>
            {saving
              ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
              : 'Save Changes'
            }
          </Button>
        </div>
      </form>

      <Separator />

      {/* Danger zone */}
      <Card className="border-red-200">
        <CardHeader>
          <CardTitle className="text-sm text-red-700">Session</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-700">Sign out of your account</p>
            <p className="text-xs text-slate-400">If you're having issues, sign out and log in again</p>
          </div>
          <Button variant="outline" className="border-red-200 text-red-600 hover:bg-red-50" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

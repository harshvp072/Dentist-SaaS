import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Lock, CheckCircle2, Loader2, LogOut } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { getInitials } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { useNavigate } from 'react-router-dom'

const profileSchema = z.object({
  full_name: z.string().min(2, 'Name is required'),
  phone:     z.string().min(10, 'Phone is required'),
})
type ProfileForm = z.infer<typeof profileSchema>

const passwordSchema = z.object({
  current_password: z.string().min(6, 'Enter current password'),
  new_password:     z.string().min(8, 'Minimum 8 characters'),
  confirm_password: z.string(),
}).refine(d => d.new_password === d.confirm_password, {
  message: "Passwords don't match",
  path: ['confirm_password'],
})
type PasswordForm = z.infer<typeof passwordSchema>

export function AccountSettingsPage() {
  const { profile, user, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const [profileSaved, setProfileSaved] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [pwSaved, setPwSaved]           = useState(false)
  const [pwError, setPwError]           = useState('')

  const {
    register: regProfile, handleSubmit: handleProfile,
    formState: { errors: profileErrors, isSubmitting: profileSaving },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: profile?.full_name ?? '', phone: profile?.phone ?? '' },
  })

  const {
    register: regPw, handleSubmit: handlePw, reset: resetPw,
    formState: { errors: pwErrors, isSubmitting: pwSaving },
  } = useForm<PasswordForm>({ resolver: zodResolver(passwordSchema) })

  async function onProfileSave(data: ProfileForm) {
    setProfileError(''); setProfileSaved(false)
    try {
      const { error } = await (supabase.from('profiles') as any)
        .update({ full_name: data.full_name, phone: data.phone })
        .eq('id', user?.id)
      if (error) throw error
      await refreshProfile()
      setProfileSaved(true)
      setTimeout(() => setProfileSaved(false), 3000)
    } catch (e: unknown) {
      setProfileError(e instanceof Error ? e.message : 'Failed to save')
    }
  }

  async function onPasswordChange(data: PasswordForm) {
    setPwError(''); setPwSaved(false)
    try {
      const { error } = await supabase.auth.updateUser({ password: data.new_password })
      if (error) throw error
      resetPw()
      setPwSaved(true)
      setTimeout(() => setPwSaved(false), 3000)
    } catch (e: unknown) {
      setPwError(e instanceof Error ? e.message : 'Failed to change password')
    }
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  const ROLE_LABELS: Record<string, string> = {
    clinic_owner:  'Clinic Owner',
    dentist:       'Dentist',
    receptionist:  'Receptionist',
    staff:         'Staff',
    super_admin:   'Platform Admin',
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Account Settings</h1>
        <p className="text-sm text-slate-500 mt-0.5">Manage your personal account</p>
      </div>

      {/* Profile card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16 text-xl">
              <AvatarFallback>{getInitials(profile?.full_name ?? 'U')}</AvatarFallback>
            </Avatar>
            <div>
              <p className="font-semibold text-slate-900">{profile?.full_name}</p>
              <p className="text-sm text-slate-400">{user?.email}</p>
              <Badge className="mt-1">{ROLE_LABELS[profile?.role ?? ''] ?? profile?.role}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProfile(onProfileSave)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input {...regProfile('full_name')} />
                {profileErrors.full_name && <p className="text-xs text-red-500">{profileErrors.full_name.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input {...regProfile('phone')} />
                {profileErrors.phone && <p className="text-xs text-red-500">{profileErrors.phone.message}</p>}
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label>Email</Label>
                <Input value={user?.email ?? ''} disabled className="bg-slate-50 text-slate-400 cursor-not-allowed" />
                <p className="text-xs text-slate-400">Email cannot be changed here</p>
              </div>
            </div>

            {profileError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded p-2">{profileError}</p>}
            <div className="flex items-center justify-end gap-3">
              {profileSaved && (
                <span className="flex items-center gap-1 text-sm text-teal-600">
                  <CheckCircle2 className="h-4 w-4" /> Saved
                </span>
              )}
              <Button type="submit" disabled={profileSaving}>
                {profileSaving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save Profile'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Change password */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Lock className="h-4 w-4 text-teal-600" /> Change Password
          </CardTitle>
          <CardDescription>Use a strong password with at least 8 characters</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePw(onPasswordChange)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>New Password</Label>
              <Input type="password" placeholder="Min. 8 characters" {...regPw('new_password')} />
              {pwErrors.new_password && <p className="text-xs text-red-500">{pwErrors.new_password.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Confirm New Password</Label>
              <Input type="password" placeholder="Repeat password" {...regPw('confirm_password')} />
              {pwErrors.confirm_password && <p className="text-xs text-red-500">{pwErrors.confirm_password.message}</p>}
            </div>

            {pwError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded p-2">{pwError}</p>}
            <div className="flex items-center justify-end gap-3">
              {pwSaved && (
                <span className="flex items-center gap-1 text-sm text-teal-600">
                  <CheckCircle2 className="h-4 w-4" /> Password updated
                </span>
              )}
              <Button type="submit" disabled={pwSaving}>
                {pwSaving ? <><Loader2 className="h-4 w-4 animate-spin" /> Updating…</> : 'Change Password'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Separator />

      {/* Sign out */}
      <Card className="border-red-200">
        <CardContent className="p-5 flex items-center justify-between">
          <div>
            <p className="font-medium text-slate-800">Sign Out</p>
            <p className="text-xs text-slate-400 mt-0.5">Log out from this device</p>
          </div>
          <Button variant="outline" className="border-red-200 text-red-600 hover:bg-red-50" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
